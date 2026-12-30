"""확인 대상 재생이 실제 PostgreSQL에서 대기 줄을 집고, 성적 build를 앞 build의 줄과 함께 물리고, 뺀 대상을 빼고, 실패를 다시 집지 않는지 본다
(ADR 0090 결정 6·8)."""

from __future__ import annotations

import itertools
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from typing import Any

import pytest

from eatbid.learned_pick.model_import import frozen_model, import_learned_pick_model
from eatbid.learned_pick.store import PsycopgLearnedPickStore
from eatbid.value_check import job
from eatbid.value_check.job import run_value_check_replay
from eatbid.value_check.model_archive import archive_value_check_models, archived_models
from eatbid.value_check.store import PsycopgValueCheckStore

from . import conftest
from .conftest import MigratedDatabase, PipelineServices
from .mart_support import fetch_all
from .test_history_marts_schedule import _publish_latest

BUILD_SHA = "e" * 40
# 과거 기록 mart(0~)·학습 맞춤(100~) 시험의 발행보다 늦다.
_publication_order = itertools.count(300)
_ticks = itertools.count()
# 원본 고정 파일의 공고는 2025-11 개찰이다. 이 시각이면 재생 달이 2025-01~2025-12라 그 달이 든다.
AS_OF = datetime(2026, 1, 15, 3, 0, tzinfo=UTC)

# 보관 시험이 모형을 활성으로 물리는 시각이다. 다른 파일의 모형보다 늦어 나눠 쓰는 DB에 남기면 그 파일이 모형을 물리지 못한다.
MODEL_CLOCK_START = datetime(2027, 9, 1, tzinfo=UTC)

migrated_db = conftest.fresh_db


def _tick() -> datetime:
    return AS_OF + timedelta(minutes=next(_ticks))


def _model_tick() -> datetime:
    return MODEL_CLOCK_START + timedelta(minutes=next(_ticks))


@pytest.fixture
def store(
    pipeline_services: PipelineServices, migrated_db: MigratedDatabase
) -> PsycopgValueCheckStore:
    return PsycopgValueCheckStore(pipeline_services.connection, migrated_db.connect)


@pytest.fixture
def no_targets(pipeline_services: PipelineServices) -> None:
    with (
        pipeline_services.connection.transaction(),
        pipeline_services.connection.cursor() as cursor,
    ):
        cursor.execute(
            "update app.value_check_target set removed_at = now(), removed_by_principal_id = added_by_principal_id where removed_at is null"
        )


def _run(
    services: PipelineServices, store: PsycopgValueCheckStore, as_of: datetime = AS_OF
) -> Any:
    at = _tick()
    return run_value_check_replay(
        services.connection, store, as_of=as_of, built_at=at, build_sha=BUILD_SHA
    )


def _published_firm(services: PipelineServices) -> int:
    """원본 고정 파일을 발행하고 그 공고에 투찰한 업체 하나를 돌려준다."""
    _, publication_id = _publish_latest(services, order=next(_publication_order))
    ((party,),) = fetch_all(
        services,
        """
        select min(b.supplier_party_id)
          from ingest.publication_record pr
          join core.auction_revision r using (normalized_record_id)
          join core.bid_submission b using (auction_revision_id)
         where pr.publication_id = %s and b.bid_rate > 0 and b.bid_rate < 200
        """,
        (publication_id,),
    )
    return int(party)


def _add(services: PipelineServices, party: int) -> int:
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute(
            "insert into app.principal default values returning principal_id"
        )
        principal = cursor.fetchone()
        assert principal is not None
        cursor.execute(
            """
            insert into app.value_check_target
              (business_number, supplier_party_id, reason, added_at, added_by_principal_id)
            values ('9000000506', %s, '영업 상담', %s, %s)
            returning value_check_target_id
            """,
            # 넣은 시각은 재생 시계(AS_OF) 앞이다. 실패 뒤 다시 집기는 "실패 시작보다 늦게 넣었나"로 가르므로 같은 시계여야 한다.
            (party, AS_OF - timedelta(hours=1), principal[0]),
        )
        row = cursor.fetchone()
    assert row is not None
    return int(row[0])


def _remove(services: PipelineServices, target: int) -> None:
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute(
            "update app.value_check_target set removed_at = now(), removed_by_principal_id = added_by_principal_id where value_check_target_id = %s",
            (target,),
        )


def _scores(services: PipelineServices, build_id: int) -> list[tuple[Any, ...]]:
    return fetch_all(
        services,
        """
        select supplier_party_id, award_month_kst, model_id, outcome, auction_count,
               actual_replay_wins, actual_expected_wins, computed_in_build_id
          from mart.value_model_score where build_id = %s
         order by supplier_party_id, award_month_kst, model_id
        """,
        (build_id,),
    )


def _status(services: PipelineServices, build_id: int) -> str:
    ((status,),) = fetch_all(
        services, "select status from mart.build where build_id = %s", (build_id,)
    )
    return str(status)


def test_대기_줄_하나를_재생해_12달_세_모델_줄을_올리고_다시_돌면_할_일이_없다(
    pipeline_services: PipelineServices, store: PsycopgValueCheckStore, no_targets: None
) -> None:
    party = _published_firm(pipeline_services)
    _add(pipeline_services, party)

    result = _run(pipeline_services, store)

    assert result.status == "active" and result.supplier_party_id == party
    assert (result.from_month, result.to_month) == ("2025-01", "2025-12")
    assert (
        result.build_id is not None
        and _status(pipeline_services, result.build_id) == "active"
    )
    rows = _scores(pipeline_services, result.build_id)
    assert len(rows) == result.row_count == 36
    november = [row for row in rows if row[1] == date(2025, 11, 1)]
    # 원본 고정 파일의 공고가 든 달이다. 같은 DB를 쓰는 다른 시험이 그 업체 공고를 더 올릴 수 있어 공고 수는 고정하지 않고
    # 세 모델 줄이 같은 공고 집합을 센다는 것만 본다. B0·V6는 직전 석 달 기억이 70건에 못 미쳐 못 내고, K2는 그 달 모형이 없다.
    assert [(row[2], row[3]) for row in november] == [
        ("b0", "below-memory-minimum"),
        ("k2", "no-model"),
        ("v6", "below-memory-minimum"),
    ]
    assert november[0][4] == november[1][4] == november[2][4] >= 1
    assert Decimal(november[0][6]) > 0
    ((read_seconds, from_month, computed_in),) = fetch_all(
        pipeline_services,
        """
        select read_seconds, from_month_kst, computed_in_build_id
          from mart.value_model_score_target where build_id = %s
        """,
        (result.build_id,),
    )
    assert Decimal(read_seconds) > 0
    assert from_month == date(2025, 1, 1) and computed_in == result.build_id

    again = _run(pipeline_services, store)
    assert (again.status, again.reason, again.waiting_targets) == (
        "skipped",
        "no-pending",
        0,
    )


def test_새_대상은_앞_build의_줄을_옮겨_함께_물리고_뺀_대상은_다음_build에서_빠진다(
    pipeline_services: PipelineServices, store: PsycopgValueCheckStore, no_targets: None
) -> None:
    party = _published_firm(pipeline_services)
    first = _add(pipeline_services, party)
    # 성적 키가 업체라 앞 시험이 이 달 성적을 이미 낸 업체는 다시 계산하지 않는다. 한 달 뒤 기준으로 돌려 달 넘김으로 다시 매기게 한다.
    february = AS_OF + timedelta(days=31)
    one = _run(pipeline_services, store, february)
    assert one.build_id is not None and one.supplier_party_id == party
    # 관측된 공고가 없는 업체도 성적 줄은 생긴다(달마다 0건).
    second_party = party + 900_000
    _add(pipeline_services, second_party)

    two = _run(pipeline_services, store, february)

    assert two.kept_targets == 1 and two.supplier_party_id == second_party
    assert _status(pipeline_services, one.build_id) == "superseded"
    rows = _scores(pipeline_services, two.build_id)
    assert len(rows) == 72
    # 옮긴 줄은 처음 계산한 build를 가리킨다.
    assert {row[7] for row in rows if row[0] == party} == {one.build_id}
    assert {row[7] for row in rows if row[0] == second_party} == {two.build_id}
    assert all(row[4] == 0 for row in rows if row[0] == second_party)

    _remove(pipeline_services, first)
    three = _run(pipeline_services, store, february)

    assert (three.dropped_targets, three.supplier_party_id) == (1, None)
    rows = _scores(pipeline_services, three.build_id)
    assert {row[0] for row in rows} == {second_party}
    assert {row[7] for row in rows} == {two.build_id}


def test_재생이_실패하면_build를_failed로_남기고_같은_달에는_그_업체를_다시_집지_않는다(
    pipeline_services: PipelineServices,
    store: PsycopgValueCheckStore,
    no_targets: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    party = _published_firm(pipeline_services)
    _add(pipeline_services, party)

    def broken(*_: object, **__: object) -> list[object]:
        raise job.ValueCheckComputeError("시험이 일부러 낸 실패")

    monkeypatch.setattr(job, "score_firm", broken)
    march = AS_OF + timedelta(days=59)
    with pytest.raises(job.ValueCheckComputeError):
        _run(pipeline_services, store, march)
    ((build_id, status, category),) = fetch_all(
        pipeline_services,
        """
        select build_id, status, failure_category from mart.build
         where mart_name = 'value_model_score' order by build_id desc limit 1
        """,
    )
    assert (status, category) == ("failed", "CONFIGURATION")
    assert _scores(pipeline_services, int(build_id)) == []

    monkeypatch.undo()
    after = _run(pipeline_services, store, march)
    # 앞 시험이 남긴 성적이 있으면 그 줄을 빼는 build는 생길 수 있다. 실패한 대상은 집지 않고 대기 수에만 남는다.
    assert after.supplier_party_id is None and after.waiting_targets == 1


def _model_builds(services: PipelineServices) -> dict[int, str]:
    return {
        int(build_id): str(status)
        for build_id, status in fetch_all(
            services,
            "select build_id, status from mart.build where mart_name = 'learned_pick_model'",
        )
    }


def test_달별_모형을_보관해도_활성_모형은_그대로고_다시_보관하면_같은_build를_쓴다(
    pipeline_services: PipelineServices, migrated_db: MigratedDatabase
) -> None:
    """왜: 보관은 지난 달 K2 재생용이다. 활성 모형이 바뀌면 지금 고객 값이 바뀐다(ADR 0090 결정 6)."""
    _publish_latest(pipeline_services, order=next(_publication_order))
    learned = PsycopgLearnedPickStore(pipeline_services.connection, migrated_db.connect)
    at = _model_tick()
    imported = import_learned_pick_model(
        pipeline_services.connection,
        learned,
        frozen_model("2026-12"),
        as_of=at,
        built_at=at,
        build_sha=BUILD_SHA,
    )
    before = _model_builds(pipeline_services)
    active_before = {build for build, status in before.items() if status == "active"}
    assert imported.build_id in active_before

    models = archived_models()[:2]
    at = _model_tick()
    first = archive_value_check_models(
        pipeline_services.connection,
        learned,
        models,
        as_of=at,
        built_at=at,
        build_sha=BUILD_SHA,
    )

    after = _model_builds(pipeline_services)
    assert {
        build for build, status in after.items() if status == "active"
    } == active_before
    assert {build: after[build] for build in before} == before
    new = {month.build_id for month in first.months if not month.reused}
    assert new and {after[build] for build in new} == {"verified"}

    at = _model_tick()
    again = archive_value_check_models(
        pipeline_services.connection,
        learned,
        models,
        as_of=at,
        built_at=at,
        build_sha=BUILD_SHA,
    )
    assert all(month.reused for month in again.months)
    assert [m.build_id for m in again.months] == [m.build_id for m in first.months]
    assert _model_builds(pipeline_services) == after


def test_운영자가_3년을_고르면_12달씩_끊어_36달을_재생하고_1년_성적은_그_기간을_담지_못해_다시_계산한다(
    pipeline_services: PipelineServices, store: PsycopgValueCheckStore, no_targets: None
) -> None:
    party = _published_firm(pipeline_services)
    target = _add(pipeline_services, party)
    # 앞 시험들보다 늦은 기준이라 그 성적이 있어도 달 넘김으로 다시 매긴다. 같은 DB의 뒤 시험을 흔들지 않게 이 파일 맨 끝에 둔다.
    april = AS_OF + timedelta(days=90)
    one_year = _run(pipeline_services, store, april)
    assert one_year.supplier_party_id == party
    assert (one_year.from_month, one_year.to_month) == ("2025-04", "2026-03")
    with (
        pipeline_services.connection.transaction(),
        pipeline_services.connection.cursor() as cursor,
    ):
        cursor.execute(
            "update app.value_check_target set period_months = 36 where value_check_target_id = %s",
            (target,),
        )

    three_years = _run(pipeline_services, store, april)

    assert three_years.supplier_party_id == party
    assert (three_years.from_month, three_years.to_month) == ("2023-04", "2026-03")
    assert three_years.build_id is not None
    rows = [
        row
        for row in _scores(pipeline_services, three_years.build_id)
        if row[0] == party
    ]
    assert len({row[1] for row in rows}) == 36 and len(rows) == 108
    # 덩이 경계(2024-04·2025-04)를 지나도 원본 공고가 든 달(2025-11)의 숫자는 1년 재생과 같다.
    november = [row[2:6] for row in rows if row[1] == date(2025, 11, 1)]
    before = [
        row[2:6]
        for row in _scores(pipeline_services, one_year.build_id or 0)
        if row[0] == party and row[1] == date(2025, 11, 1)
    ]
    assert november == before
    again = _run(pipeline_services, store, april)
    assert (again.status, again.reason) == ("skipped", "no-pending")
