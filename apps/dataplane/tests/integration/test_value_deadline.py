"""마감이 가까운데 K2 값이 없는 공고를 찾는 기대가 무엇에서 열리고 무엇에서 열리지 않는지 실제 PostgreSQL로 확인한다(#1535, ADR 0115 결정 9).

공고·발행·열린 공고 스냅숏은 이 파일이 직접 심고, 값 build는 실제 값 작업이 만든다. 기준 시각을 다른 시험보다 뒤(2027-12)로 두어 다른 시험이
남긴 공고가 "마감 12시간 안"에 들지 않게 한다.
"""

from __future__ import annotations

from collections.abc import Iterator
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

import pytest

from eatbid.learned_pick.store import PsycopgLearnedPickStore
from eatbid.learned_pick.train_job import train_learned_pick_model
from eatbid.mart.models import MartBuildPlan
from eatbid.monitoring.expectations import EXPECTATIONS
from eatbid.monitoring.value_coverage import VALUE_COVERAGE
from eatbid.monitoring.value_deadline import VALUE_PENDING_NEAR_DEADLINE

from . import test_learned_pick_tickets as tickets
from .conftest import PipelineServices
from .mart_support import (
    MART_COMPUTED_AT,
    build_mart,
    create_source_release,
    fetch_all,
    mart_plan,
)
from .test_learned_pick import BUILD_SHA, _publish, _tick
from .test_learned_pick_tickets import FakeEngine, _build, _notice, _party
from .test_learned_pick_train import FakeTrainer
from .test_mart_visible_since import _retire_active

# 2027-12-10 09:30 KST. 유예 30분을 빼면 09:00이라 08:54 회차가 "가장 최근에 지난 정규 회차"다.
AT = datetime(2027, 12, 10, 0, 30, tzinfo=UTC)
SLOT = datetime(2027, 12, 9, 23, 54, tzinfo=UTC)
BEFORE_SLOT = SLOT - timedelta(minutes=5)
DEADLINE = AT + timedelta(hours=3)

store = tickets.store
engine = tickets.engine
frozen = tickets.frozen


@pytest.fixture
def december_model(
    pipeline_services: PipelineServices, store: PsycopgLearnedPickStore, frozen: int
) -> Iterator[None]:
    """2027-12 개찰 공고를 계산하는 모형을 물리고, 이 파일이 물린 스냅숏을 끝에 물린다."""
    at = _tick()
    train_learned_pick_model(
        pipeline_services.connection,
        store,
        as_of=datetime(2027, 12, 3, tzinfo=UTC),
        built_at=at,
        build_sha=BUILD_SHA,
        now=_tick,
        award_month="2027-12",
        train=FakeTrainer(),
    )
    yield
    _retire_active(pipeline_services, "open_auction_snapshot")


def _listed_notice(
    services: PipelineServices,
    amount: int,
    *,
    deadline: datetime = DEADLINE,
    published_at: datetime | None = BEFORE_SLOT,
    **changes: Any,
) -> int:
    """마감 시각과 발행이 끝난 시각을 정해 공고 하나를 심는다. `changes`는 개정본 열을 바꾼다."""
    attempt_id, _ = _notice(services, base_amount=amount, opened_at=deadline)
    with services.connection.transaction(), services.connection.cursor() as cursor:
        for column, value in changes.items():
            cursor.execute(
                f"update core.auction_revision set {column} = %s where auction_attempt_id = %s",
                (value, attempt_id),
            )
        if published_at is not None:
            _publish_revision(cursor, attempt_id, published_at)
    return attempt_id


def _publish_revision(cursor: Any, attempt_id: int, finished_at: datetime) -> None:
    """공고의 개정본을 실은 발행이다. 반영을 시작한 시각은 이르고 끝난 시각만 `finished_at`이다.

    시작 시각을 다른 시험의 발행보다 앞에 두어 값 작업이 고르는 최신 발행을 바꾸지 않는다.
    """
    run_id, publication_id = uuid4(), uuid4()
    started_at = datetime(2026, 8, 1, tzinfo=UTC)
    cursor.execute(
        """
        insert into ingest.run
          (run_id, mode, status, build_sha, parser_version, started_at, ended_at,
           expected_count, captured_count, published_count)
        values (%s, 'backfill', 'published', %s, 'eat-v7', %s, %s, 1, 1, 1)
        """,
        (run_id, "f" * 64, started_at, started_at),
    )
    cursor.execute(
        """
        insert into ingest.publication
          (publication_id, run_id, status, validated_at, activated_at, expected_count,
           normalized_count, published_count, canonical_fingerprint, projector_version,
           projected_member_count, projection_progressed_at)
        values (%s, %s, 'published', %s, %s, 1, 1, 1, %s, 'projector-1', 1, %s)
        """,
        (publication_id, run_id, started_at, started_at, "e" * 64, finished_at),
    )
    cursor.execute(
        """
        insert into ingest.publication_record (publication_id, normalized_record_id)
        select %s, normalized_record_id from core.auction_revision where auction_attempt_id = %s
        """,
        (publication_id, attempt_id),
    )


def _show(services: PipelineServices, *attempts: int) -> None:
    """열린 공고 스냅숏 build 하나에 공고들을 싣고 활성으로 물린다."""
    _retire_active(services, "open_auction_snapshot")

    def fill(connection: Any, *, plan: MartBuildPlan, build_id: int) -> int:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                insert into mart.open_auction_snapshot
                  (build_id, auction_attempt_id, observed_at, observation_id, closes_at)
                select %s, r.auction_attempt_id, %s, r.observation_id, r.deadline_at
                  from core.auction_revision r
                 where r.auction_attempt_id = any(%s)
                """,
                (build_id, plan.as_of, list(attempts)),
            )
            return int(cursor.rowcount)

    plan = mart_plan(create_source_release(services), mart_name="open_auction_snapshot")
    build_mart(services, replace(plan, computed_at=MART_COMPUTED_AT), fill)


def _judge(services: PipelineServices, key: str, at: datetime) -> list[tuple[Any, ...]]:
    expectation = next(item for item in EXPECTATIONS if item.key == key)
    return fetch_all(services, expectation.sql, {**expectation.parameters, "at": at})


def _pending(services: PipelineServices, at: datetime = AT) -> list[tuple[Any, ...]]:
    return _judge(services, VALUE_PENDING_NEAR_DEADLINE, at)


def _registered_at(
    services: PipelineServices, supplier_party_id: int, at: datetime
) -> None:
    """그 업체의 사업장을 그 시각에 등록한 것으로 옮긴다."""
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute(
            """
            update app.registered_business b set registered_at = %s
              from app.learned_pick_value_target t
             where t.registered_business_id = b.registered_business_id and t.supplier_party_id = %s
            """,
            (at, supplier_party_id),
        )


def test_정규_회차가_빠뜨린_공고가_여럿이어도_한_건으로_열고_값이_생기면_닫는다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    december_model: None,
) -> None:
    services = pipeline_services
    _party(services)
    valued = _listed_notice(services, 1_000_011)
    built = _build(services, store, as_of=SLOT - timedelta(hours=1))
    _show(services, valued)
    assert _pending(services) == []

    later = _listed_notice(services, 1_000_012, deadline=DEADLINE + timedelta(hours=1))
    sooner = _listed_notice(services, 1_000_013)
    _show(services, valued, later, sooner)

    ((notices, firms, earliest, notice_ids, firm_ids, build_id, slot),) = _pending(
        services
    )
    assert (notices, firms) == (2, 0)
    assert (earliest, notice_ids, firm_ids) == (DEADLINE, f"{sooner} {later}", None)
    assert (build_id, slot) == (built.build_id, SLOT)
    # 어느 업체에도 없는 공고는 업체끼리 견주는 기대에 걸리지 않는다. 이 기대를 따로 두는 까닭이다.
    assert _judge(services, VALUE_COVERAGE, AT) == []

    _publish(services)
    _build(services, store, as_of=SLOT)
    assert _pending(services) == []


def test_값이_없는_것이_정상인_공고는_세지_않는다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    december_model: None,
) -> None:
    services = pipeline_services
    _party(services)
    _build(services, store, as_of=SLOT - timedelta(hours=1))
    _show(
        services,
        # 다음 달에 개찰한다.
        _listed_notice(services, 1_000_021, opened_at=datetime(2028, 1, 5, tzinfo=UTC)),
        _listed_notice(services, 1_000_022, source_status="공고취소"),
        _listed_notice(services, 1_000_023, base_amount=None),
        _listed_notice(services, 1_000_024, floor_rate=88),
        # 직전 정규 회차 뒤에 발행이 끝났다. 다음 회차가 계산한다.
        _listed_notice(services, 1_000_025, published_at=SLOT + timedelta(minutes=1)),
        # 발행 기록이 없어 회차가 볼 수 있었는지 모른다.
        _listed_notice(services, 1_000_026, published_at=None),
        # 마감이 12시간보다 멀거나 이미 지났다.
        _listed_notice(services, 1_000_027, deadline=AT + timedelta(hours=13)),
        _listed_notice(services, 1_000_028, deadline=AT - timedelta(minutes=1)),
    )

    assert _pending(services) == []


def test_밤에_올라온_공고는_아침_첫_정규_회차가_지난_뒤에_센다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    december_model: None,
) -> None:
    services = pipeline_services
    _party(services)
    _build(services, store, as_of=SLOT - timedelta(hours=11))
    # 전날 23:30 KST에 올라와 그날 마지막 정규 회차(22:54)는 보지 못했다.
    notice = _listed_notice(
        services, 1_000_031, published_at=datetime(2027, 12, 9, 14, 30, tzinfo=UTC)
    )
    _show(services, notice)

    six_kst, half_past_eight_kst = (
        datetime(2027, 12, 9, hour, 30, tzinfo=UTC) for hour in (21, 23)
    )
    assert _pending(services, six_kst) == []
    ((notices, *_, slot),) = _pending(services, half_past_eight_kst)
    assert (notices, slot) == (1, datetime(2027, 12, 9, 22, 54, tzinfo=UTC))


def test_등록하고_90분_넘게_기다린_업체를_세고_5분_회차가_다루면_닫는다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    december_model: None,
) -> None:
    services = pipeline_services
    _party(services)
    notice = _listed_notice(services, 1_000_041)
    built_as_of = AT - timedelta(hours=2)
    built = _build(services, store, as_of=built_as_of)
    _show(services, notice)
    waiting, recent, missed = _party(services), _party(services), _party(services)
    _registered_at(services, waiting, AT - timedelta(minutes=91))
    _registered_at(services, recent, AT - timedelta(minutes=89))
    # build가 봤어야 하는데 빠뜨린 업체는 `value-coverage`가 알린다.
    _registered_at(services, missed, built_as_of - timedelta(minutes=1))

    ((notices, firms, earliest, _, firm_ids, build_id, _),) = _pending(services)
    assert (notices, firms, firm_ids) == (0, 1, str(waiting))
    assert (earliest, build_id) == (DEADLINE, built.build_id)
    assert [
        (party, gap) for _, _, party, gap, *_ in _judge(services, VALUE_COVERAGE, AT)
    ] == [(missed, "not-in-build")]

    # 마감이 가까운 대상 공고가 없으면 기다리는 업체만으로는 열지 않는다.
    _show(services)
    assert _pending(services) == []
    _show(services, notice)

    # 기억이 모자라 값을 만들지 못한 업체도 결과가 남았으므로 기다리는 것이 아니다.
    engine.below_memory.add(waiting)
    _build(services, store, as_of=AT, only_waiting_firms=True)
    assert _pending(services) == []


def test_대상_업체가_모두_기억이_모자라면_값이_없는_공고를_세지_않는다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    december_model: None,
) -> None:
    services = pipeline_services
    engine.below_memory.add(_party(services))
    _build(services, store, as_of=SLOT - timedelta(hours=1))
    _show(services, _listed_notice(services, 1_000_051))

    assert _pending(services) == []
