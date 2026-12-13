"""줄이 화면에 처음 보인 시각(`first_visible_at`·`result_visible_at`)을 앞 활성 build에서 이어 받는지 실제 PostgreSQL에서 확인한다.

DB를 다른 test 파일과 함께 쓰므로 test마다 시작할 때 이 mart의 활성 build를 물려 "앞 build 없음"을 만든다. 이 파일의 build는
공통 시각(`MART_COMPUTED_AT`)보다 뒤에 활성이 되므로, 끝날 때 활성 build를 다시 물려 뒤 test의 전환 시각 검사가 걸리지 않게 한다.
"""

from __future__ import annotations

from collections.abc import Iterator
from dataclasses import replace
from datetime import datetime, timedelta
from decimal import Decimal
from uuid import UUID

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
)
from .test_mart_open_auction import LIST_PARSER_VERSION, _seed_list_observation

SNAPSHOT: MartName = "open_auction_snapshot"
SUMMARY: MartName = "org_round_summary"
# 이 파일 전용 외부 식별자다. 다른 파일의 목록 관측과 섞이지 않는다.
STAYING_BID_ID = "9611601"
ARRIVING_BID_ID = "9611602"
STAYING_ORGANIZATION_CODE = "199161"
ARRIVING_ORGANIZATION_CODE = "199162"
FIRST_AT = MART_COMPUTED_AT + timedelta(hours=1)
SECOND_AT = MART_COMPUTED_AT + timedelta(hours=2)
THIRD_AT = MART_COMPUTED_AT + timedelta(hours=3)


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
            services, release, bid_id=bid_id, organization_code=codes[bid_id]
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
    # 앞 build에 없던 회차가 명단을 들고 처음 나타나면 백필로 들어온 지난 회차라 모름이다.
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
