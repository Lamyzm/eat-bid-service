"""모듈 책임: 값 도달 감시 둘(`value-coverage`·`value-target-drift`)이 등록 표에서 직접 센 사업장으로 빈자리를 잡는지 실제 PostgreSQL로 고정한다.

2026-12-11 운영 상태(ws1 등록 사업장 셋, 값 대상 view와 값 build에는 하나)를 다시 세운다. 값 build는 학습 맞춤 통합 시험처럼 계산 단계만
바꿔 끼워 행을 쓴다. 이 파일의 build는 2027년 단조 시계로 물리므로 유예 판정의 기준 시각 `AT`을 그보다 뒤로 넣는다. 이용권은 view처럼
질의 시각으로 판정한다.
"""

from __future__ import annotations

from collections.abc import Iterator
from dataclasses import replace
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any, LiteralString, cast

import pytest

from eatbid.learned_pick import values_job
from eatbid.learned_pick.store import (
    LearnedPickValueFirmRow,
    LearnedPickValueRow,
    PsycopgLearnedPickStore,
)
from eatbid.learned_pick.values_job import ComputedValues
from eatbid.monitoring.expectations import EXPECTATIONS
from eatbid.monitoring.value_coverage import VALUE_COVERAGE, VALUE_TARGET_DRIFT

from .conftest import MigratedDatabase, PipelineServices
from .mart_support import fetch_all
from .test_learned_pick import (
    FAKE_TICKETS,
    ROSTER_AREA,
    _attempt,
    _build_values,
    _end_all_passes,
    _grant,
    _import_model,
    _new_party,
    _publish,
    _seat,
)

# 이 파일의 값 build(2027-03 단조 시계)보다 충분히 뒤라 유예 30분이 지났다.
AT = datetime(2027, 12, 1, tzinfo=UTC)


def _expectation(key: str) -> Any:
    return next(item for item in EXPECTATIONS if item.key == key)


def _coverage(
    services: PipelineServices, at: datetime | None = AT
) -> list[tuple[Any, ...]]:
    expectation = _expectation(VALUE_COVERAGE)
    return fetch_all(services, expectation.sql, {**expectation.parameters, "at": at})


def _drift(services: PipelineServices) -> list[tuple[Any, ...]]:
    expectation = _expectation(VALUE_TARGET_DRIFT)
    return fetch_all(services, expectation.sql, expectation.parameters)


def _register(
    services: PipelineServices, workspace_id: int, business_number: str
) -> int:
    """이미 이용권이 있는 계정에 사업장 하나를 더 등록한다."""
    ((business_id,),) = fetch_all(
        services,
        """
        insert into app.registered_business (workspace_id, business_number, registered_by_principal_id)
        select %s, %s, pass.created_by_principal_id
          from app.account_pass pass
         where pass.workspace_id = %s
         limit 1
        returning registered_business_id
        """,
        (workspace_id, business_number, workspace_id),
    )
    return int(business_id)


def _computes(
    monkeypatch: pytest.MonkeyPatch,
    auctions: tuple[tuple[int, int], ...],
    *,
    short: frozenset[int] = frozenset(),
    below: frozenset[int] = frozenset(),
) -> None:
    """대상 업체마다 공고 전부에 값을 낸다. `short` 업체는 첫 공고만, `below` 업체는 기억 부족으로 건너뛴다."""

    def computed(
        *_: Any, firms: tuple[int, ...], model_build_id: int, build_id: int, **__: Any
    ) -> ComputedValues:
        rows = tuple(
            LearnedPickValueRow(
                supplier_party_id=firm,
                auction_attempt_id=attempt_id,
                auction_revision_id=revision_id,
                multiple_ten_thousandths=9921,
                expected_position_wins=Decimal("0.123457"),
                memory_round_count=276,
                model_build_id=model_build_id,
                ticket_multiples=FAKE_TICKETS,
                computed_in_build_id=build_id,
            )
            for firm in firms
            if firm not in below
            for attempt_id, revision_id in (auctions[:1] if firm in short else auctions)
        )
        return ComputedValues(
            rows=rows,
            firms_below_memory_minimum=tuple(firm for firm in firms if firm in below),
            firm_outcomes=tuple(
                LearnedPickValueFirmRow(
                    supplier_party_id=firm,
                    outcome="below-memory-minimum" if firm in below else "computed",
                )
                for firm in firms
            ),
            carried_count=0,
            target_count=len(auctions),
            narrow_margin_count=0,
            smallest_margin=0.01,
        )

    monkeypatch.setattr(values_job, "compute_values", computed)


def _drift_under_view_picking_one_per_account(
    services: PipelineServices,
) -> list[tuple[Any, ...]]:
    """12-10~11의 틀린 view(계정마다 사업장 하나)를 거래 안에서만 세우고 drift를 묻는다. 거래는 되돌린다."""
    ((definition,),) = fetch_all(
        services, "select pg_get_viewdef('app.learned_pick_value_target'::regclass)"
    )
    body = str(definition).strip().rstrip(";")
    with services.connection.transaction(force_rollback=True):
        with services.connection.cursor() as cursor:
            # view 본문은 DB가 돌려준 정의라 리터럴이 아니다. 시험 안에서 되돌릴 거래에만 쓴다.
            statement = cast(
                LiteralString,
                f"""
                create or replace view app.learned_pick_value_target as
                select distinct on (workspace_id) *
                  from ({body}) as every_business
                 order by workspace_id, registered_business_id
                """,
            )
            cursor.execute(statement)
        return _drift(services)


@pytest.fixture
def store(
    pipeline_services: PipelineServices, migrated_db: MigratedDatabase
) -> PsycopgLearnedPickStore:
    return PsycopgLearnedPickStore(pipeline_services.connection, migrated_db.connect)


@pytest.fixture
def clean_passes(pipeline_services: PipelineServices) -> Iterator[None]:
    _end_all_passes(pipeline_services)
    yield
    _end_all_passes(pipeline_services)


def test_12월_11일처럼_등록_사업장_셋_가운데_하나만_값을_받으면_두_기대가_모두_빠진_사업장을_연다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    clean_passes: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    attempt_id, revision_id, _ = _attempt(
        pipeline_services, _publish(pipeline_services)
    )
    _import_model(pipeline_services, store)
    _computes(monkeypatch, ((attempt_id, revision_id),))

    # 해들만 등록된 계정에서 값 build를 물린다.
    _new_party(pipeline_services, "6000085001")
    workspace_id = _grant(pipeline_services, "6000085001")
    built = _build_values(pipeline_services, store)
    assert built.build_id is not None
    assert _coverage(pipeline_services) == []
    assert _drift(pipeline_services) == []

    # 그 build의 입력 시각 전에 도란·여우비도 같은 계정에 등록돼 있었다(등록 시각이 build의 as_of보다 이르다).
    doran = _new_party(pipeline_services, "6000085002")
    yeoubi = _new_party(pipeline_services, "6000085003")
    doran_business = _register(pipeline_services, workspace_id, "6000085002")
    yeoubi_business = _register(pipeline_services, workspace_id, "6000085003")

    rows = _coverage(pipeline_services)
    assert [(row[1], row[2], row[3], row[4], row[5]) for row in rows] == [
        (doran_business, doran, "not-in-build", 1, 1),
        (yeoubi_business, yeoubi, "not-in-build", 1, 1),
    ]
    assert {row[6] for row in rows} == {built.build_id}

    ((registered, targeted, missing, extra),) = (
        _drift_under_view_picking_one_per_account(pipeline_services)
    )
    assert (registered, targeted, extra) == (3, 1, None)
    assert missing == (
        f"ws{workspace_id}/rb{doran_business}/sp{doran} "
        f"ws{workspace_id}/rb{yeoubi_business}/sp{yeoubi}"
    )

    # 바른 view와 다음 build가 들어오면 둘 다 닫힌다.
    assert _drift(pipeline_services) == []
    _publish(pipeline_services)
    _build_values(pipeline_services, store)
    assert _coverage(pipeline_services) == []


def test_기억이_모자란_업체는_명시된_결과라_열지_않고_공고_일부만_받은_업체는_빠진_공고_수로_연다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    clean_passes: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    first = _attempt(pipeline_services, _publish(pipeline_services))
    second = _attempt(pipeline_services, _publish(pipeline_services))
    _import_model(pipeline_services, store)
    _new_party(pipeline_services, "6000085011")
    short = _new_party(pipeline_services, "6000085012")
    below = _new_party(pipeline_services, "6000085013")
    _grant(pipeline_services, "6000085011")
    short_workspace = _grant(pipeline_services, "6000085012")
    _grant(pipeline_services, "6000085013")
    _computes(
        monkeypatch,
        ((first[0], first[1]), (second[0], second[1])),
        short=frozenset({short}),
        below=frozenset({below}),
    )
    _build_values(pipeline_services, store)

    rows = _coverage(pipeline_services)
    assert [(row[0], row[2], row[3], row[4], row[5]) for row in rows] == [
        (short_workspace, short, "missing-values", 1, 2)
    ]
    assert _drift(pipeline_services) == []


def test_값_build가_물린_지_30분이_안_됐거나_build_뒤에_등록한_사업장은_아직_빈자리로_보지_않는다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    clean_passes: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    attempt_id, revision_id, _ = _attempt(
        pipeline_services, _publish(pipeline_services)
    )
    _import_model(pipeline_services, store)
    _computes(monkeypatch, ((attempt_id, revision_id),))
    _new_party(pipeline_services, "6000085021")
    workspace_id = _grant(pipeline_services, "6000085021")
    built = _build_values(pipeline_services, store)
    assert built.build_id is not None
    late = _new_party(pipeline_services, "6000085022")
    late_business = _register(pipeline_services, workspace_id, "6000085022")

    # build가 물린 시각(2027) 기준 30분 안이면 아직 보지 않는다.
    ((built_at,),) = fetch_all(
        pipeline_services,
        "select activated_at from mart.build where build_id = %s",
        (built.build_id,),
    )
    assert _coverage(pipeline_services, at=built_at) == []
    assert len(_coverage(pipeline_services)) == 1

    # build의 입력 시각 뒤에 등록한 사업장은 다음 build의 몫이다.
    fetch_all(
        pipeline_services,
        """
        update app.registered_business set registered_at = %s
         where registered_business_id = %s returning registered_business_id
        """,
        (AT, late_business),
    )
    assert _coverage(pipeline_services) == []
    assert late  # 업체는 이어졌지만 아직 기대 밖이다


def test_값을_만들지_않는_자리_밖_사업장과_build_뒤에_받은_지역은_빈자리로_보지_않는다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    clean_passes: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    attempt_id, revision_id, _ = _attempt(
        pipeline_services, _publish(pipeline_services)
    )
    _import_model(pipeline_services, store)
    _new_party(pipeline_services, "6000085031")
    elsewhere = _new_party(pipeline_services, "6000085032")
    _new_party(pipeline_services, "6000085033")
    _grant(pipeline_services, "6000085031")
    # 이웃 시의 자리만 있는 계정과 자리가 없는 계정이다. 공고의 지역은 `ROSTER_AREA`다.
    elsewhere_workspace = _grant(pipeline_services, "6000085032", areas=("15653",))
    seatless_workspace = _grant(pipeline_services, "6000085033", areas=())
    _computes(monkeypatch, ((attempt_id, revision_id),), short=frozenset())

    def only_in_area(*args: Any, **options: Any) -> ComputedValues:
        computed = every_firm(*args, **options)
        return replace(
            computed,
            rows=tuple(r for r in computed.rows if r.supplier_party_id != elsewhere),
        )

    every_firm = values_job.compute_values
    monkeypatch.setattr(values_job, "compute_values", only_in_area)
    _build_values(pipeline_services, store)
    assert _coverage(pipeline_services) == []

    # build 뒤에 그 지역의 자리를 받은 계정은 다음 build의 몫이다.
    _seat(pipeline_services, elsewhere_workspace, ROSTER_AREA, added_at=AT)
    _seat(pipeline_services, seatless_workspace, ROSTER_AREA, added_at=AT)
    assert _coverage(pipeline_services) == []

    # build 전부터 그 지역에도 자리가 있었다면 빠진 값이다.
    _seat(pipeline_services, elsewhere_workspace, ROSTER_AREA, item="수산물")
    ((workspace, _, party, gap, missing, due, *_),) = _coverage(pipeline_services)
    assert (workspace, party, gap) == (elsewhere_workspace, elsewhere, "missing-values")
    assert (missing, due) == (1, 1)
