"""모듈 책임: 새로 지어도 같은 내용이 될 회차에서 열린 공고 스냅샷 활성 build를 그대로 쓸지 판정한다(ADR 0133).

정시 수집은 매일 24시간 10분마다 돈다. 밤과 주말의 회차는 대부분 목록이 앞 회차와 같은데, 회차마다 스냅샷을 통째로
다시 지으면 열린 공고 전체가 하루 144번 새 행으로 쌓인다(성수기 build 하나가 1만5천 행 안팎, 보존 7일). 발행은 건너뛰지
않는다 — 재호출 기준과 수집 늦음 판정이 발행된 회차를 읽는다. 건너뛰는 것은 같은 내용의 파생 행뿐이다.

판정은 새 build가 실을 재료를 견준다. 목록 줄의 값, 공고마다의 최신 개정본, 발행에서 제외된 관측이 활성 build 때와 같으면
같은 내용이다. 견주지 않는 재료(기관 이름, 지역 번역, 품목 어휘)는 `REUSE_WITHIN`이 덮는다.
"""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from eatbid.mart.latest_revision import latest_revision_order
from eatbid.mart.listed_auctions import (
    ListedAuction,
    ListObservation,
    parse_listed_rows,
    read_list_observations,
)
from eatbid.mart.models import MartBuildPlan, OpenedMartBuild
from eatbid.storage.object_store import RawObjectStore

# 활성 build를 이보다 오래 다시 쓰지 않는다. 10분 주기에서 아무것도 바뀌지 않아도 세 회차에 한 번은 새로 짓는 값이다.
# 화면의 "○○까지 반영"은 활성 build가 담은 마지막 회차라서 더 길게 잡으면 수집이 도는데도 그 시각이 멈춰 보인다.
REUSE_WITHIN = timedelta(minutes=25)

# 세 `not exists`는 활성 build를 지은 뒤에 core와 제외 원장이 움직였는지를 묻는다. 목록이 그대로여도 상세 개정본은
# 바뀔 수 있다 — 마감 뒤 재호출과 재처리는 목록 신호 없이 개정본을 만든다.
_REUSABLE_BUILD_SQL = f"""
select build.build_id, build.row_count
  from mart.build as build
 where build.mart_name = %(mart_name)s
   and build.status = 'active'
   and build.calc_version = %(calc_version)s
   and build.builder_version = %(builder_version)s
   and build.region_scheme is not distinct from %(region_scheme)s
   and build.computed_at between %(computed_at)s - %(reuse_within)s::interval
                             and %(computed_at)s
   and not exists (
         select 1
           from ingest.publication as publication
           join ingest.publication_exclusion as exclusion
             on exclusion.publication_id = publication.publication_id
          where publication.status = 'published'
            and publication.activated_at >= build.started_at
       )
   and not exists (
         select 1
           from mart.open_auction_snapshot as snapshot
           left join lateral (
                  select revision.auction_revision_id
                    from core.auction_revision as revision
                   where revision.auction_attempt_id = snapshot.auction_attempt_id
                   order by {latest_revision_order("revision")}
                   limit 1
                ) as latest on true
          where snapshot.build_id = build.build_id
            and snapshot.terms_revision_id is distinct from latest.auction_revision_id
       )
"""

_LISTED_SQL = """
select attempt.external_bid_id, snapshot.bid_count, snapshot.source_last_changed_at,
       snapshot.closes_at, snapshot.base_amount, snapshot.source_status_label
  from mart.open_auction_snapshot as snapshot
  join core.auction_attempt as attempt
    on attempt.auction_attempt_id = snapshot.auction_attempt_id
 where snapshot.build_id = %(build_id)s
"""


def reusable_open_snapshot(
    connection: Any, *, plan: MartBuildPlan, store: RawObjectStore
) -> OpenedMartBuild | None:
    """이 계획으로 지어도 활성 build와 같은 내용이면 그 build를, 하나라도 다르면 None을 돌려준다. 쓰지 않는다."""
    with connection.transaction():
        candidate = _reusable_build(connection, plan)
        if candidate is None:
            return None
        stored = _stored_rows(connection, candidate.build_id)
        observations = read_list_observations(
            connection, source_release_id=plan.source_release_id
        )
    # 원문은 트랜잭션 밖에서 읽는다. R2 응답을 기다리는 동안 DB 트랜잭션을 열어 둘 까닭이 없다.
    if not observations or not _lists_same_rows(plan, store, observations, stored):
        return None
    return candidate


def _reusable_build(connection: Any, plan: MartBuildPlan) -> OpenedMartBuild | None:
    with connection.cursor() as cursor:
        cursor.execute(
            _REUSABLE_BUILD_SQL,
            {
                "mart_name": plan.mart_name,
                "calc_version": plan.calc_version,
                "builder_version": plan.builder_version,
                "region_scheme": plan.region_scheme,
                "computed_at": plan.computed_at,
                "reuse_within": REUSE_WITHIN,
            },
        )
        row = cursor.fetchone()
    if row is None:
        return None
    return OpenedMartBuild(
        build_id=int(row[0]), status="active", row_count=int(row[1] or 0)
    )


def _stored_rows(connection: Any, build_id: int) -> frozenset[ListedAuction]:
    with connection.cursor() as cursor:
        cursor.execute(_LISTED_SQL, {"build_id": build_id})
        return frozenset(ListedAuction(*row) for row in cursor.fetchall())


def _lists_same_rows(
    plan: MartBuildPlan,
    store: RawObjectStore,
    observations: tuple[ListObservation, ...],
    stored: frozenset[ListedAuction],
) -> bool:
    """새 목록과 활성 build의 줄 집합이 같은가. 처음 만난 다른 줄에서 멈춰 바뀐 회차가 목록을 두 번 다 읽지 않게 한다.

    집합으로 견주는 까닭: 목록이 쪽 사이에서 밀리면 한 공고가 두 쪽에 실릴 수 있고, 줄 수가 달라도 값이 같으면 화면은 같다.
    """
    seen: set[ListedAuction] = set()
    for observation in observations:
        for _, listed in parse_listed_rows(
            store, observation, parser_version=plan.parser_version
        ):
            if listed.closes_implausibly_late(observation.fetched_at):
                continue
            if listed not in stored:
                return False
            seen.add(listed)
    return len(seen) == len(stored)
