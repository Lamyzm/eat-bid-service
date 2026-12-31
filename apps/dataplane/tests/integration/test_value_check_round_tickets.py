"""재생 성적의 K2 공고 줄에 실은 값 목록이 저장되고, 다음 build로 그대로 옮겨지고, 꼴이 틀리거나 빠지면 드러나는지 실제 PostgreSQL로 본다
(#1571, ADR 0148 결정 9).

목록을 만드는 계산은 `value_check/test_replay_tickets.py`가 본다. 여기서는 지어낸 업체와 공고 번호로 저장만 본다. mart 표는 core 번호에
FK를 두지 않으므로 공고를 심지 않아도 된다.
"""

from __future__ import annotations

from dataclasses import replace
from datetime import UTC, date, datetime
from typing import Any
from uuid import UUID

import psycopg
import pytest

from eatbid.learned_pick.tickets import TICKET_COUNT
from eatbid.value_check import store as store_module
from eatbid.value_check.job import run_value_check_replay
from eatbid.value_check.reader import read_check_state
from eatbid.value_check.replay import REPLAY_RULE_VERSION
from eatbid.value_check.results import ValueCheckReplayResult
from eatbid.value_check.store import (
    ComputeTarget,
    PsycopgValueCheckStore,
    RoundRow,
    ScoreBuildPlan,
)

from . import conftest
from .conftest import MigratedDatabase, PipelineServices
from .mart_support import create_source_release, fetch_all

migrated_db = conftest.fresh_db

AT = datetime(2026, 12, 31, tzinfo=UTC)
NOVEMBER = date(2026, 11, 1)
FIRST_FIRM, SECOND_FIRM = 9_101, 9_102
NOTICE = 9_201
MULTIPLE = 9921
# 값이 커지는 순서가 아니다. 저장이 차례를 바꾸면 드러난다.
TICKETS = (MULTIPLE, *range(10000 + TICKET_COUNT - 1, 10000, -1))


@pytest.fixture
def store(
    pipeline_services: PipelineServices, migrated_db: MigratedDatabase
) -> PsycopgValueCheckStore:
    return PsycopgValueCheckStore(pipeline_services.connection, migrated_db.connect)


def _plan(release: UUID, key: str) -> ScoreBuildPlan:
    return ScoreBuildPlan(
        source_release_id=release,
        publication_id=None,
        calc_version=f"{REPLAY_RULE_VERSION}-{key}",
        builder_version="e" * 40,
        as_of=AT,
        started_at=AT,
        computed_at=AT,
    )


K2_ROW = RoundRow(
    auction_attempt_id=NOTICE,
    auction_revision_id=NOTICE,
    award_month=NOVEMBER,
    model_id="k2",
    multiple_ten_thousandths=MULTIPLE,
    replay_awarded=True,
    in_sample=False,
    ticket_multiples=TICKETS,
)
B0_ROW = replace(K2_ROW, model_id="b0", ticket_multiples=None)


def _build(
    store: PsycopgValueCheckStore,
    plan: ScoreBuildPlan,
    firm: int,
    *,
    previous: int | None = None,
    keep: tuple[int, ...] = (),
) -> int:
    compute = ComputeTarget(
        supplier_party_id=firm, from_month=NOVEMBER, to_month=NOVEMBER
    )
    opened = store.open_build(plan, compute)
    row_count = store.fill(
        plan,
        opened.build_id,
        previous_build_id=previous,
        keep=keep,
        compute=compute,
        rows=[],
        rounds=[K2_ROW, B0_ROW],
        read_seconds=0.1,
        compute_seconds=0.1,
    )
    store.verify_build(plan, opened.build_id, row_count, len(keep) + 1)
    store.activate_build(plan, opened.build_id)
    return opened.build_id


def _lists(services: PipelineServices, build_id: int) -> list[tuple[Any, ...]]:
    return fetch_all(
        services,
        """
        select supplier_party_id, model_id, ticket_multiples, computed_in_build_id
          from mart.value_model_score_round where build_id = %s
         order by supplier_party_id, model_id
        """,
        (build_id,),
    )


def test_K2_줄의_목록은_차례대로_저장되고_다음_build로_그대로_옮겨진다(
    pipeline_services: PipelineServices, store: PsycopgValueCheckStore
) -> None:
    release = create_source_release(pipeline_services)
    first = _build(store, _plan(release, "first"), FIRST_FIRM)
    assert _lists(pipeline_services, first) == [
        (FIRST_FIRM, "b0", None, first),
        (FIRST_FIRM, "k2", list(TICKETS), first),
    ]

    second = _build(
        store,
        _plan(release, "second"),
        SECOND_FIRM,
        previous=first,
        keep=(FIRST_FIRM,),
    )

    assert _lists(pipeline_services, second) == [
        (FIRST_FIRM, "b0", None, first),
        (FIRST_FIRM, "k2", list(TICKETS), first),
        (SECOND_FIRM, "b0", None, second),
        (SECOND_FIRM, "k2", list(TICKETS), second),
    ]


def test_목록의_꼴이_틀리면_데이터베이스가_막고_열을_모르는_앞_버전의_쓰기는_받는다(
    pipeline_services: PipelineServices, store: PsycopgValueCheckStore
) -> None:
    plan = _plan(create_source_release(pipeline_services), "shape")
    compute = ComputeTarget(
        supplier_party_id=FIRST_FIRM, from_month=NOVEMBER, to_month=NOVEMBER
    )
    build_id = store.open_build(plan, compute).build_id
    wrong: dict[str, tuple[str, list[int | None]]] = {
        "열아홉 개": ("k2", [*TICKETS[:-1]]),
        "첫 값이 배수와 다름": ("k2", [9922, *TICKETS[1:]]),
        "칸 밖(위)": ("k2", [*TICKETS[:-1], 10201]),
        "칸 밖(아래)": ("k2", [*TICKETS[:-1], 9799]),
        "빈칸": ("k2", [*TICKETS[:-1], None]),
        "K2가 아닌 줄": ("b0", [*TICKETS]),
    }
    columns = """build_id, supplier_party_id, auction_attempt_id, auction_revision_id, award_month_kst, model_id,
        multiple_ten_thousandths, replay_awarded, in_sample, computed_in_build_id, source_release_id,
        publication_id, calc_version, computed_at"""

    def values(model_id: str) -> tuple[Any, ...]:
        return (
            build_id,
            FIRST_FIRM,
            NOTICE,
            NOTICE,
            NOVEMBER,
            model_id,
            MULTIPLE,
            True,
            False,
            build_id,
            plan.source_release_id,
            None,
            plan.calc_version,
            AT,
        )

    for name, (model_id, tickets) in wrong.items():
        with (
            pytest.raises(psycopg.errors.CheckViolation) as caught,
            pipeline_services.connection.transaction(),
        ):
            pipeline_services.connection.execute(
                f"insert into mart.value_model_score_round ({columns}, ticket_multiples) values ({', '.join(['%s'] * 14)}, %s::smallint[])",
                (*values(model_id), tickets),
            )
        assert (
            caught.value.diag.constraint_name == "value_model_score_round_tickets_shape"
        ), name

    # 앞 버전 이미지로 롤백하면 재생 작업이 새 열을 적지 않은 insert로 K2 줄을 쓴다.
    with pipeline_services.connection.transaction():
        pipeline_services.connection.execute(
            f"insert into mart.value_model_score_round ({columns}) values ({', '.join(['%s'] * 14)})",
            values("k2"),
        )
    assert _lists(pipeline_services, build_id) == [(FIRST_FIRM, "k2", None, build_id)]
    store.fail_build(build_id, "CONFIGURATION")


def test_롤백한_동안_목록_없이_옮긴_업체는_다시_계산할_대상으로_드러난다(
    pipeline_services: PipelineServices,
    store: PsycopgValueCheckStore,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """왜: 앞 버전은 새 열을 빼고 옮긴다. 계산한 build의 판은 지금 판이라 판만 보면 끝난 업체로 보이고, 목록은 달이 바뀔 때까지 빈다."""
    release = create_source_release(pipeline_services)
    first = _build(store, _plan(release, "before-rollback"), FIRST_FIRM)
    with monkeypatch.context() as patch:
        patch.setattr(
            store_module,
            "_COPY_ROUNDS_SQL",
            store_module._COPY_ROUNDS_SQL.replace(" ticket_multiples,", ""),
        )
        rolled_back = _build(
            store,
            _plan(release, "rolled-back"),
            SECOND_FIRM,
            previous=first,
            keep=(FIRST_FIRM,),
        )

    state = read_check_state(pipeline_services.connection)
    assert state.active_build_id == rolled_back
    assert {row.rule_version for row in state.active_rows} == {REPLAY_RULE_VERSION}
    assert state.without_tickets == {FIRST_FIRM}

    _build(
        store,
        _plan(release, "redeployed"),
        FIRST_FIRM,
        previous=rolled_back,
        keep=(SECOND_FIRM,),
    )
    assert read_check_state(pipeline_services.connection).without_tickets == frozenset()


def test_마이그레이션보다_먼저_돈_회차는_원장에_아무것도_남기지_않는다(
    pipeline_services: PipelineServices, store: PsycopgValueCheckStore
) -> None:
    """왜: 배포에서 새 이미지는 마이그레이션보다 먼저 선다. 그 회차가 계산 오류로 남으면 그 업체는 다음 달까지 다시 계산되지 않는다."""
    rename = "alter table mart.value_model_score_round rename column {} to {}"
    builds = "select build_id, status from mart.build order by build_id"
    before = fetch_all(pipeline_services, builds)

    def run() -> ValueCheckReplayResult:
        return run_value_check_replay(
            pipeline_services.connection,
            store,
            as_of=AT,
            built_at=AT,
            build_sha="e" * 40,
        )

    with pipeline_services.connection.transaction():
        pipeline_services.connection.execute(rename.format("ticket_multiples", "later"))
    try:
        with pytest.raises(psycopg.errors.UndefinedColumn):
            run()
        assert fetch_all(pipeline_services, builds) == before
    finally:
        with pipeline_services.connection.transaction():
            pipeline_services.connection.execute(
                rename.format("later", "ticket_multiples")
            )

    run()
