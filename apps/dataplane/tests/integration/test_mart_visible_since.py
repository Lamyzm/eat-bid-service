"""줄이 화면에 처음 보인 시각(`first_visible_at`·`result_visible_at`)을 앞 활성 build에서 이어 받는지 실제 PostgreSQL에서 확인한다.

DB를 다른 test 파일과 함께 쓰므로 test마다 시작할 때 이 mart의 활성 build를 물려 "앞 build 없음"을 만든다. 이 파일의 build는
공통 시각(`MART_COMPUTED_AT`)보다 뒤에 활성이 되므로, 끝날 때 활성 build를 다시 물려 뒤 test의 전환 시각 검사가 걸리지 않게 한다.
"""

from __future__ import annotations

from collections.abc import Callable, Iterator
from dataclasses import replace
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Any
from uuid import UUID, uuid4

import pytest

from eatbid.mart.models import MartBuildPlan, MartName
from eatbid.mart.open_auction_snapshot import open_auction_snapshot_filler
from eatbid.mart.org_round_summary import fill_org_round_summary

from .conftest import PipelineServices
from .mart_seed import SeededEvidence, seed_evidence, seed_organization, seed_round
from .mart_support import (
    MART_COMPUTED_AT,
    build_mart,
    create_source_release,
    fetch_all,
    mart_plan,
    open_build,
)
from .test_mart_open_auction import LIST_PARSER_VERSION, _seed_list_observation

SNAPSHOT: MartName = "open_auction_snapshot"
SUMMARY: MartName = "org_round_summary"
# 이 파일 전용 외부 식별자다. 다른 파일의 목록 관측과 섞이지 않는다.
STAYING_BID_ID = "9611601"
ARRIVING_BID_ID = "9611602"
# 물린 build까지 보는 시험은 다른 시험이 남긴 build와 섞이지 않게 공고를 따로 쓴다.
KEPT_BID_ID = "9611611"
RETURNING_BID_ID = "9611612"
UNKNOWN_BID_ID = "9611613"
NEVER_SHOWN_BID_ID = "9611614"
ALWAYS_BID_ID = "9611621"
MISSTAMPED_BID_ID = "9611622"
STAYING_ORGANIZATION_CODE = "199161"
ARRIVING_ORGANIZATION_CODE = "199162"
FIRST_AT = MART_COMPUTED_AT + timedelta(hours=1)
SECOND_AT = MART_COMPUTED_AT + timedelta(hours=2)
THIRD_AT = MART_COMPUTED_AT + timedelta(hours=3)
FOURTH_AT = MART_COMPUTED_AT + timedelta(hours=4)
FIFTH_AT = MART_COMPUTED_AT + timedelta(hours=5)
SIXTH_AT = MART_COMPUTED_AT + timedelta(hours=6)


def _retire_active(services: PipelineServices, mart_name: MartName) -> None:
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute(
            """
            update mart.build
               set status = 'superseded', superseded_at = activated_at,
                   retain_until = activated_at + interval '7 days'
             where mart_name = %s and status = 'active'
            """,
            (mart_name,),
        )


@pytest.fixture
def no_active_build(pipeline_services: PipelineServices) -> Iterator[None]:
    for mart_name in (SNAPSHOT, SUMMARY):
        _retire_active(pipeline_services, mart_name)
    yield
    for mart_name in (SNAPSHOT, SUMMARY):
        _retire_active(pipeline_services, mart_name)


def _plan(release: UUID, mart_name: MartName, computed_at: datetime) -> MartBuildPlan:
    plan = mart_plan(
        release,
        mart_name=mart_name,
        parser_version=LIST_PARSER_VERSION if mart_name == SNAPSHOT else "eat-v2",
    )
    return replace(plan, computed_at=computed_at)


def _release_with(services: PipelineServices, *bid_ids: str) -> UUID:
    release = create_source_release(services)
    codes = {
        STAYING_BID_ID: STAYING_ORGANIZATION_CODE,
        ARRIVING_BID_ID: ARRIVING_ORGANIZATION_CODE,
    }
    for bid_id in bid_ids:
        _seed_list_observation(
            services,
            release,
            bid_id=bid_id,
            organization_code=codes.get(bid_id, STAYING_ORGANIZATION_CODE),
        )
    return release


def _first_visible(
    services: PipelineServices, build_id: int
) -> dict[str, datetime | None]:
    rows = fetch_all(
        services,
        """
        select attempt.external_bid_id, snapshot.first_visible_at
          from mart.open_auction_snapshot as snapshot
          join core.auction_attempt as attempt
            on attempt.auction_attempt_id = snapshot.auction_attempt_id
         where snapshot.build_id = %s
        """,
        (build_id,),
    )
    return {str(bid_id): visible_at for bid_id, visible_at in rows}


def test_앞_활성_build가_없으면_첫_build의_공고는_들어온_시각을_모른다(
    pipeline_services: PipelineServices, no_active_build: None
) -> None:
    filler = open_auction_snapshot_filler(pipeline_services.store)
    release = _release_with(pipeline_services, STAYING_BID_ID)

    build_id, _ = build_mart(
        pipeline_services, _plan(release, SNAPSHOT, FIRST_AT), filler
    )

    # 이미 열려 있던 공고에 지금 시각을 찍으면 모두 방금 들어온 것으로 보인다.
    assert _first_visible(pipeline_services, build_id) == {STAYING_BID_ID: None}


def test_새로_들어온_공고만_그_build의_활성화_시각을_받고_다음_build가_그_값을_이어_받는다(
    pipeline_services: PipelineServices, no_active_build: None
) -> None:
    filler = open_auction_snapshot_filler(pipeline_services.store)
    first, _ = build_mart(
        pipeline_services,
        _plan(_release_with(pipeline_services, STAYING_BID_ID), SNAPSHOT, FIRST_AT),
        filler,
    )
    second, _ = build_mart(
        pipeline_services,
        _plan(
            _release_with(pipeline_services, STAYING_BID_ID, ARRIVING_BID_ID),
            SNAPSHOT,
            SECOND_AT,
        ),
        filler,
    )
    third, _ = build_mart(
        pipeline_services,
        _plan(
            _release_with(pipeline_services, STAYING_BID_ID, ARRIVING_BID_ID),
            SNAPSHOT,
            THIRD_AT,
        ),
        filler,
    )

    assert _first_visible(pipeline_services, first) == {STAYING_BID_ID: None}
    # 앞 build에 없던 공고만 이번 활성화 시각을 받는다. 있던 공고의 모름은 모름으로 남는다.
    assert _first_visible(pipeline_services, second) == {
        STAYING_BID_ID: None,
        ARRIVING_BID_ID: SECOND_AT,
    }
    # 다음 build는 새 시각이 아니라 처음 보인 build의 시각을 잇는다.
    assert _first_visible(pipeline_services, third) == {
        STAYING_BID_ID: None,
        ARRIVING_BID_ID: SECOND_AT,
    }
    ((activated_at,),) = fetch_all(
        pipeline_services,
        "select activated_at from mart.build where build_id = %s",
        (second,),
    )
    assert activated_at == SECOND_AT


def test_활성_build에서_빠졌다_돌아온_공고는_물린_build의_처음_보인_시각을_이어_받는다(
    pipeline_services: PipelineServices, no_active_build: None
) -> None:
    filler = open_auction_snapshot_filler(pipeline_services.store)

    def snapshot(computed_at: datetime, *bid_ids: str) -> int:
        release = _release_with(pipeline_services, *bid_ids)
        build_id, _ = build_mart(
            pipeline_services, _plan(release, SNAPSHOT, computed_at), filler
        )
        return build_id

    snapshot(FIRST_AT, KEPT_BID_ID, UNKNOWN_BID_ID)
    second = snapshot(SECOND_AT, KEPT_BID_ID, UNKNOWN_BID_ID, RETURNING_BID_ID)
    # 재대조가 옛 목록으로 지은 스냅숏을 뒤늦게 올린 자리다. 두 공고가 잠시 빠진다.
    snapshot(THIRD_AT, KEPT_BID_ID)
    # 활성이 되지 못하고 실패한 build에만 있던 공고는 화면에 나온 적이 없다.
    failed_plan = _plan(
        _release_with(pipeline_services, KEPT_BID_ID, NEVER_SHOWN_BID_ID),
        SNAPSHOT,
        THIRD_AT + timedelta(minutes=10),
    )
    failed = open_build(pipeline_services, failed_plan)
    filler(pipeline_services.connection, plan=failed_plan, build_id=failed)
    pipeline_services.connection.commit()
    with (
        pipeline_services.connection.transaction(),
        pipeline_services.connection.cursor() as cursor,
    ):
        cursor.execute(
            "update mart.build set status = 'failed', failure_category = 'CONFIGURATION' where build_id = %s",
            (failed,),
        )

    returned = snapshot(
        FOURTH_AT, KEPT_BID_ID, UNKNOWN_BID_ID, RETURNING_BID_ID, NEVER_SHOWN_BID_ID
    )

    assert _first_visible(pipeline_services, second)[RETURNING_BID_ID] == SECOND_AT
    assert _first_visible(pipeline_services, returned) == {
        KEPT_BID_ID: None,
        # 첫 build부터 있던 공고의 모름은 잠시 빠졌다 돌아와도 모름이다.
        UNKNOWN_BID_ID: None,
        RETURNING_BID_ID: SECOND_AT,
        NEVER_SHOWN_BID_ID: FOURTH_AT,
    }


def test_물린_build마다_값이_다르면_가장_먼저_활성이_된_build의_시각을_잇는다(
    pipeline_services: PipelineServices, no_active_build: None
) -> None:
    filler = open_auction_snapshot_filler(pipeline_services.store)

    def snapshot(
        computed_at: datetime, *bid_ids: str, fill: Callable[..., int] = filler
    ) -> int:
        release = _release_with(pipeline_services, *bid_ids)
        build_id, _ = build_mart(
            pipeline_services, _plan(release, SNAPSHOT, computed_at), fill
        )
        return build_id

    def misstamping_filler(connection: Any, *, plan: Any, build_id: int) -> int:
        """바로 앞 build만 보던 때처럼, 돌아온 공고에 돌아온 시각을 남긴다."""
        row_count = filler(connection, plan=plan, build_id=build_id)
        with connection.cursor() as cursor:
            cursor.execute(
                """
                update mart.open_auction_snapshot as snapshot
                   set first_visible_at = %s
                  from core.auction_attempt as attempt
                 where attempt.auction_attempt_id = snapshot.auction_attempt_id
                   and snapshot.build_id = %s
                   and attempt.external_bid_id = %s
                """,
                (plan.computed_at, build_id, MISSTAMPED_BID_ID),
            )
            assert cursor.rowcount == 1
        return row_count

    snapshot(FIRST_AT, ALWAYS_BID_ID)
    snapshot(SECOND_AT, ALWAYS_BID_ID, MISSTAMPED_BID_ID)
    snapshot(THIRD_AT, ALWAYS_BID_ID)
    misstamped = snapshot(
        FOURTH_AT, ALWAYS_BID_ID, MISSTAMPED_BID_ID, fill=misstamping_filler
    )
    snapshot(FIFTH_AT, ALWAYS_BID_ID)
    returned = snapshot(SIXTH_AT, ALWAYS_BID_ID, MISSTAMPED_BID_ID)

    assert _first_visible(pipeline_services, misstamped)[MISSTAMPED_BID_ID] == FOURTH_AT
    assert _first_visible(pipeline_services, returned) == {
        ALWAYS_BID_ID: None,
        MISSTAMPED_BID_ID: SECOND_AT,
    }


def _add_roster(
    services: PipelineServices, evidence: SeededEvidence, attempt_id: int
) -> None:
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute(
            """
            insert into core.bid_submission
              (auction_revision_id, auction_attempt_id, opened_at, roster_ordinal,
               source_supplier_account_id, supplier_party_id, amount, currency, bid_rate,
               source_status_code_value_id, observation_id)
            select revision.auction_revision_id, revision.auction_attempt_id, revision.opened_at, 1,
                   %s, %s, 900000.00, 'KRW', 90.500, %s, %s
              from core.auction_revision as revision
             where revision.auction_attempt_id = %s
             order by revision.auction_revision_id desc
             limit 1
            """,
            (
                evidence.source_supplier_account_id,
                evidence.supplier_party_id,
                evidence.status_code_value_id,
                evidence.observation_id,
                attempt_id,
            ),
        )


def _result_visible(
    services: PipelineServices, build_id: int, attempt_ids: tuple[int, ...]
) -> dict[int, datetime | None]:
    rows = fetch_all(
        services,
        """
        select auction_attempt_id, result_visible_at
          from mart.org_round_summary
         where build_id = %s and auction_attempt_id = any(%s)
        """,
        (build_id, list(attempt_ids)),
    )
    return {int(attempt_id): visible_at for attempt_id, visible_at in rows}


def test_명단이_새로_생긴_회차만_결과가_보인_시각을_받고_이어_받는다(
    pipeline_services: PipelineServices, no_active_build: None
) -> None:
    evidence = seed_evidence(pipeline_services)
    organization_id = seed_organization(pipeline_services, "결과 시각 시험 학교")
    opened_at = MART_COMPUTED_AT - timedelta(days=1)

    def round_() -> int:
        return seed_round(
            pipeline_services,
            evidence,
            organization_id=organization_id,
            opened_at=opened_at,
            awarded_rate=None,
            floor_rate=Decimal("88.000"),
        )

    # 첫 build 전부터 명단이 있던 회차, 첫 build 뒤에 명단이 생기는 회차, 명단 없이 남는 회차.
    already = round_()
    _add_roster(pipeline_services, evidence, already)
    arriving = round_()
    pending = round_()
    attempts = (already, arriving, pending)

    first, _ = build_mart(
        pipeline_services,
        _plan(create_source_release(pipeline_services), SUMMARY, FIRST_AT),
        fill_org_round_summary,
    )
    _add_roster(pipeline_services, evidence, arriving)
    # 앞 build에 없던 회차가 정기 수집 밖에서(백필, 재처리) 명단을 들고 처음 나타나면 지난 회차라 모름이다.
    backfilled = round_()
    _add_roster(pipeline_services, evidence, backfilled)
    second, _ = build_mart(
        pipeline_services,
        _plan(create_source_release(pipeline_services), SUMMARY, SECOND_AT),
        fill_org_round_summary,
    )
    third, _ = build_mart(
        pipeline_services,
        _plan(create_source_release(pipeline_services), SUMMARY, THIRD_AT),
        fill_org_round_summary,
    )

    assert _result_visible(pipeline_services, first, attempts) == {
        already: None,
        arriving: None,
        pending: None,
    }
    expected = {already: None, arriving: SECOND_AT, pending: None, backfilled: None}
    assert (
        _result_visible(pipeline_services, second, (*attempts, backfilled)) == expected
    )
    assert (
        _result_visible(pipeline_services, third, (*attempts, backfilled)) == expected
    )


def _publish_roster(
    services: PipelineServices,
    evidence: SeededEvidence,
    attempt_id: int,
    *,
    mode: str,
    finished_at: datetime,
    status: str = "published",
) -> None:
    """회차의 개정본에 명단을 달고, 그 개정본을 실은 발행을 원장에 심는다. 발행은 `finished_at`에 마지막 묶음을 반영했다."""
    _add_roster(services, evidence, attempt_id)
    published = status == "published"
    run_id, publication_id = uuid4(), uuid4()
    started_at = finished_at - timedelta(minutes=5)
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute(
            """
            insert into ingest.run
              (run_id, mode, status, build_sha, parser_version, started_at, ended_at,
               expected_count, captured_count, published_count)
            values (%s, %s, %s, %s, 'eat-v7', %s, %s, 1, 1, %s)
            """,
            (
                run_id,
                mode,
                "published" if published else "validated",
                "f" * 64,
                started_at,
                started_at if published else None,
                int(published),
            ),
        )
        cursor.execute(
            """
            insert into ingest.publication
              (publication_id, run_id, status, validated_at, activated_at, expected_count,
               normalized_count, published_count, canonical_fingerprint, projector_version,
               projected_member_count, projection_progressed_at)
            values (%s, %s, %s, %s, %s, 1, 1, %s, %s, %s, 1, %s)
            """,
            (
                publication_id,
                run_id,
                status,
                started_at,
                started_at if published else None,
                int(published),
                "e" * 64 if published else None,
                "projector-1" if published else None,
                finished_at,
            ),
        )
        cursor.execute(
            """
            with counted as (
              update core.auction_revision set roster_submission_count = 1
               where auction_attempt_id = %s
              returning normalized_record_id
            )
            insert into ingest.publication_record (publication_id, normalized_record_id)
            select %s, normalized_record_id from counted
            """,
            (attempt_id, publication_id),
        )


def test_앞_build에_없던_회차는_정기_수집이_명단을_실었을_때만_결과가_보인_시각을_받는다(
    pipeline_services: PipelineServices, no_active_build: None
) -> None:
    evidence = seed_evidence(pipeline_services)
    organization_id = seed_organization(pipeline_services, "처음 본 회차 시험 학교")
    build_mart(
        pipeline_services,
        _plan(create_source_release(pipeline_services), SUMMARY, FIRST_AT),
        fill_org_round_summary,
    )
    # 두 회차 모두 앞 build에 없었고 명단을 든 채 처음 들어왔다. 서버는 정기 수집이 실은 회차를 발행이 끝난 때부터 화면에 낸다.
    collected, replayed = (
        seed_round(
            pipeline_services,
            evidence,
            organization_id=organization_id,
            opened_at=MART_COMPUTED_AT - timedelta(days=1),
            awarded_rate=None,
        )
        for _ in range(2)
    )
    finished_at = FIRST_AT + timedelta(minutes=7)
    for attempt_id, mode in ((collected, "poll-results"), (replayed, "replay")):
        _publish_roster(
            pipeline_services, evidence, attempt_id, mode=mode, finished_at=finished_at
        )
    expected = {collected: finished_at, replayed: None}
    for computed_at in (SECOND_AT, THIRD_AT):
        build_id, _ = build_mart(
            pipeline_services,
            _plan(create_source_release(pipeline_services), SUMMARY, computed_at),
            fill_org_round_summary,
        )
        assert (
            _result_visible(pipeline_services, build_id, (collected, replayed))
            == expected
        )


def test_정기_수집이_실은_명단은_발행이_끝난_시각을_받고_재처리는_build_활성화_시각을_받는다(
    pipeline_services: PipelineServices, no_active_build: None
) -> None:
    evidence = seed_evidence(pipeline_services)
    organization_id = seed_organization(pipeline_services, "발행 시각 시험 학교")
    collected, replayed, projecting, repeated = (
        seed_round(
            pipeline_services,
            evidence,
            organization_id=organization_id,
            opened_at=MART_COMPUTED_AT - timedelta(days=1),
            awarded_rate=None,
        )
        for _ in range(4)
    )
    attempts = (collected, replayed, projecting, repeated)
    build_mart(
        pipeline_services,
        _plan(create_source_release(pipeline_services), SUMMARY, FIRST_AT),
        fill_org_round_summary,
    )
    finished_at = FIRST_AT + timedelta(minutes=7, microseconds=345_678)
    until_millisecond = finished_at.replace(microsecond=345_000)
    _publish_roster(
        pipeline_services,
        evidence,
        collected,
        mode="poll-results",
        finished_at=finished_at,
    )
    _publish_roster(
        pipeline_services, evidence, replayed, mode="replay", finished_at=finished_at
    )
    # build가 읽는 동안 묶음을 반영하던 발행이다. 마지막 묶음의 시각을 쓴다.
    _publish_roster(
        pipeline_services,
        evidence,
        projecting,
        mode="poll-open",
        finished_at=finished_at,
        status="projecting",
    )
    _publish_roster(
        pipeline_services,
        evidence,
        repeated,
        mode="daily-reconcile",
        finished_at=finished_at,
    )
    second, _ = build_mart(
        pipeline_services,
        _plan(create_source_release(pipeline_services), SUMMARY, SECOND_AT),
        fill_org_round_summary,
    )
    expected = {
        collected: until_millisecond,
        replayed: SECOND_AT,
        projecting: until_millisecond,
        repeated: until_millisecond,
    }
    assert _result_visible(pipeline_services, second, attempts) == expected
    third, _ = build_mart(
        pipeline_services,
        _plan(create_source_release(pipeline_services), SUMMARY, THIRD_AT),
        fill_org_round_summary,
    )
    assert _result_visible(pipeline_services, third, attempts) == expected
