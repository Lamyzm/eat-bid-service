"""내용이 같은 회차가 활성 스냅샷을 다시 쓰고, 하나라도 다르면 새로 짓는지 실제 PostgreSQL에서 확인한다(ADR 0133 결정 2)."""

from __future__ import annotations

from collections.abc import Iterator
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from functools import partial
from pathlib import Path
from typing import Any
from uuid import UUID

import pytest
from psycopg.pq import TransactionStatus
from psycopg.rows import dict_row

from eatbid.mart.build_exclusion import fill_build_exclusions
from eatbid.mart.listed_auctions import LIST_ENDPOINT
from eatbid.mart.models import MartBuildPlan
from eatbid.mart.open_auction_snapshot import open_auction_snapshot_filler
from eatbid.mart.open_snapshot_reuse import REUSE_WITHIN, reusable_open_snapshot
from eatbid.mart.postgres_repository import PsycopgMartBuildRepository

from .conftest import MigratedDatabase, PipelineServices
from .mart_seed import seed_evidence, seed_organization, seed_round
from .mart_support import build_mart, create_source_release, mart_plan
from .test_mart_build_exclusion import (
    _revision을_만든다,
    _관측을_받는다,
    _제외를_적는다,
    _창을_연다,
)
from .test_normalize_validate import capture_detail, start_run

LIST_BODY = (
    (Path(__file__).parents[1] / "fixtures" / "eat" / "bid-list-one.xml")
    .read_bytes()
    .replace(b"5610615", b"9610715")
)
SNAPSHOT = "open_auction_snapshot"
CALC_VERSION = "mart-reuse"
# 같은 DB를 쓰는 다른 시험이 활성으로 남긴 build를 대체할 수 있게 그보다 늦은 시각에 짓는다.
BUILT_AT = datetime(2028, 3, 1, 3, 0, tzinfo=UTC)
NEXT_TICK = BUILT_AT + timedelta(minutes=10)


@pytest.fixture
def 스냅샷_시험(pipeline_services: PipelineServices) -> Iterator[PipelineServices]:
    """먼 미래에 활성화한 build를 활성으로 남기면 뒤에 도는 시험이 그것을 대체하지 못한다. 끝에 스스로 물러난다."""
    try:
        yield pipeline_services
    finally:
        connection = pipeline_services.connection
        connection.rollback()
        with connection.transaction(), connection.cursor() as cursor:
            cursor.execute(
                "update mart.build set status = 'superseded', superseded_at = activated_at,"
                " retain_until = activated_at where calc_version = %s and status = 'active'",
                (CALC_VERSION,),
            )


def _목록_회차(services: PipelineServices, *bodies: bytes) -> UUID:
    """목록 쪽마다 관측 하나를 남긴 release다."""
    source_release_id = create_source_release(services)
    for page, body in enumerate(bodies, start=1):
        run_id = start_run(services, parser_version="eat-v1")
        observation_id = capture_detail(
            services,
            run_id=run_id,
            external_bid_id=f"page-{page}",
            body=body,
            endpoint=LIST_ENDPOINT,
        )
        with services.connection.transaction(), services.connection.cursor() as cursor:
            cursor.execute(
                "insert into ingest.source_release_run (source_release_id, run_id) values (%s, %s)",
                (source_release_id, run_id),
            )
            cursor.execute(
                "insert into ingest.source_release_observation (source_release_id, observation_id) "
                "values (%s, %s)",
                (source_release_id, observation_id),
            )
    return source_release_id


def _계획(
    source_release_id: UUID, *, computed_at: datetime = NEXT_TICK
) -> MartBuildPlan:
    return replace(
        mart_plan(
            source_release_id,
            mart_name=SNAPSHOT,
            calc_version=CALC_VERSION,
            parser_version="eat-v1",
            as_of=computed_at,
        ),
        started_at=computed_at,
        computed_at=computed_at,
    )


def _활성_build(services: PipelineServices, *bodies: bytes) -> int:
    fill_snapshot = open_auction_snapshot_filler(services.store)

    def 운영과_같이_채운다(
        connection: Any, *, plan: MartBuildPlan, build_id: int
    ) -> int:
        # 공용 helper는 mart 표만 채운다. 운영 저장소(`PsycopgMartBuildRepository`)는 같은 build에 제외 사실도 싣는다.
        row_count = fill_snapshot(connection, plan=plan, build_id=build_id)
        fill_build_exclusions(connection, plan=plan, build_id=build_id)
        return row_count

    build_id, _ = build_mart(
        services,
        _계획(_목록_회차(services, *bodies), computed_at=BUILT_AT),
        운영과_같이_채운다,
    )
    return build_id


def _다시_쓸_build(services: PipelineServices, plan: MartBuildPlan) -> int | None:
    found = reusable_open_snapshot(services.connection, plan=plan, store=services.store)
    return None if found is None else found.build_id


def test_목록이_같은_회차는_활성_build를_그대로_쓴다(
    스냅샷_시험: PipelineServices, migrated_db: MigratedDatabase
) -> None:
    build_id = _활성_build(스냅샷_시험, LIST_BODY)
    repository = PsycopgMartBuildRepository(
        스냅샷_시험.connection,
        migrated_db.connect,
        {},
        reusable={SNAPSHOT: partial(reusable_open_snapshot, store=스냅샷_시험.store)},
    )

    found = repository.reusable_build(_계획(_목록_회차(스냅샷_시험, LIST_BODY)))

    assert found is not None
    assert (found.build_id, found.status, found.row_count) == (build_id, "active", 1)
    # 판정은 읽기만 하고 트랜잭션을 남기지 않는다. 뒤이은 build 열기가 빈 연결을 요구한다.
    assert 스냅샷_시험.connection.info.transaction_status is TransactionStatus.IDLE


def test_한_공고가_두_쪽에_실려도_값이_같으면_같은_목록이다(
    스냅샷_시험: PipelineServices,
) -> None:
    build_id = _활성_build(스냅샷_시험, LIST_BODY)

    assert (
        _다시_쓸_build(
            스냅샷_시험, _계획(_목록_회차(스냅샷_시험, LIST_BODY, LIST_BODY))
        )
        == build_id
    )


@pytest.mark.parametrize(
    ("before", "after"),
    [
        (b'<Col id="BID_CNT">0</Col>', b'<Col id="BID_CNT">1</Col>'),
        ("입찰공고".encode(), "낙찰".encode()),
        (b"20260914100000000", b"20260914110000000"),
        (b"20260902175956000", b"20260903090000000"),
        (b"69000000", b"69000001"),
        (b"9610715", b"9610716"),
    ],
    ids=["투찰_수", "상태", "마감", "변경_시각", "기초금액", "다른_공고"],
)
def test_목록_값이_하나라도_바뀌면_새로_짓는다(
    스냅샷_시험: PipelineServices, before: bytes, after: bytes
) -> None:
    changed = LIST_BODY.replace(before, after)
    assert changed != LIST_BODY
    _활성_build(스냅샷_시험, LIST_BODY)

    assert _다시_쓸_build(스냅샷_시험, _계획(_목록_회차(스냅샷_시험, changed))) is None


def test_목록에서_공고가_사라지면_새로_짓는다(스냅샷_시험: PipelineServices) -> None:
    _활성_build(스냅샷_시험, LIST_BODY, LIST_BODY.replace(b"9610715", b"9610717"))

    assert (
        _다시_쓸_build(스냅샷_시험, _계획(_목록_회차(스냅샷_시험, LIST_BODY))) is None
    )


def test_활성_build가_25분을_넘으면_목록이_같아도_새로_짓는다(
    스냅샷_시험: PipelineServices,
) -> None:
    build_id = _활성_build(스냅샷_시험, LIST_BODY)
    release_id = _목록_회차(스냅샷_시험, LIST_BODY)

    한계 = BUILT_AT + REUSE_WITHIN
    assert _다시_쓸_build(스냅샷_시험, _계획(release_id, computed_at=한계)) == build_id
    assert (
        _다시_쓸_build(
            스냅샷_시험, _계획(release_id, computed_at=한계 + timedelta(seconds=1))
        )
        is None
    )


def test_계산_버전이나_이미지가_바뀌면_새로_짓는다(
    스냅샷_시험: PipelineServices,
) -> None:
    _활성_build(스냅샷_시험, LIST_BODY)
    plan = _계획(_목록_회차(스냅샷_시험, LIST_BODY))

    assert _다시_쓸_build(스냅샷_시험, replace(plan, calc_version="mart-r99")) is None
    assert _다시_쓸_build(스냅샷_시험, replace(plan, builder_version="f" * 40)) is None


def test_build_뒤에_개정본이_생긴_공고가_있으면_새로_짓는다(
    스냅샷_시험: PipelineServices,
) -> None:
    """마감 뒤 재호출과 재처리는 목록이 그대로여도 개정본을 만든다."""
    changed = LIST_BODY.replace(b"9610715", b"9610718")
    _활성_build(스냅샷_시험, changed)
    plan = _계획(_목록_회차(스냅샷_시험, changed))
    assert _다시_쓸_build(스냅샷_시험, plan) is not None

    seed_round(
        스냅샷_시험,
        seed_evidence(스냅샷_시험),
        organization_id=seed_organization(스냅샷_시험, "합성 기관 재사용"),
        opened_at=None,
        awarded_rate=None,
        floor_rate=Decimal("88.000000"),
        sido_code_value_id=None,
        sigungu_code_value_id=None,
        external_bid_id="9610718",
        item_label="기타",
    )

    assert _다시_쓸_build(스냅샷_시험, plan) is None


def test_제외가_늘면_발행_시각이_build보다_앞서도_새로_짓는다(
    스냅샷_시험: PipelineServices,
) -> None:
    """제외 사실은 build의 부속 행이다(ADR 0061 결정 6). 목록이 같아도 화면의 제외 표시가 달라진다.

    `_제외를_적는다`의 발행 시각은 build보다 앞선다. 활성화 시각은 투영 파드가 시작한 시각이라, build보다 먼저 시작해 나중에
    커밋한 발행이 이 꼴이다. 시각으로 견주면 놓친다.
    """
    _활성_build(스냅샷_시험, LIST_BODY)
    plan = _계획(_목록_회차(스냅샷_시험, LIST_BODY))
    connection = 스냅샷_시험.connection
    assert _다시_쓸_build(스냅샷_시험, plan) is not None

    with connection.cursor(row_factory=dict_row) as cursor:
        창 = _창을_연다(cursor, start="19890501", end="19890531")
        관측 = _관측을_받는다(cursor, 창, bid_id="reuse-excluded", fetched_at=BUILT_AT)
        _제외를_적는다(cursor, 관측)
    # 커밋하지 않은 채 같은 연결로 판정하고, 정리 단계가 되돌린다.
    assert _다시_쓸_build(스냅샷_시험, plan) is None


def test_이미_실린_제외는_다시_쓰고_해소되면_새로_짓는다(
    스냅샷_시험: PipelineServices,
) -> None:
    connection = 스냅샷_시험.connection
    # build가 읽으려면 커밋해야 한다. 1991년 전체를 정확히 견주는 제외 시험이 있어 다른 해의 달을 쓴다.
    with connection.transaction(), connection.cursor(row_factory=dict_row) as cursor:
        창 = _창을_연다(cursor, start="19890601", end="19890630")
        관측 = _관측을_받는다(cursor, 창, bid_id="reuse-resolved", fetched_at=BUILT_AT)
        _제외를_적는다(cursor, 관측)
    build_id = _활성_build(스냅샷_시험, LIST_BODY)
    plan = _계획(_목록_회차(스냅샷_시험, LIST_BODY))
    assert _다시_쓸_build(스냅샷_시험, plan) == build_id

    with connection.cursor(row_factory=dict_row) as cursor:
        _revision을_만든다(cursor, 관측, bid_id="reuse-resolved")
    assert _다시_쓸_build(스냅샷_시험, plan) is None
