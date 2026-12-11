"""모듈 책임: 업체 조회의 업체 목록 mart(`firm_directory`)를 한 build에 전량으로 다시 만드는 계산 규칙을 소유한다.

관측한 모든 업체가 한 줄이다(2년 창 밖 업체 포함). 검색 후보와 업체 상세 머리가 읽는다. 창 안 숫자는 core를 다시 훑지 않고 같은 밤에
먼저 활성화한 업체 이력 build에서 센다 — 투찰 행은 개정본마다 다시 쌓여 창 안 core 행이 이력 행의 몇 배다(firm-lookup §4). 어느 이력
build에서 셌는지는 행의 `entry_build_id`가 말한다(AGENTS 7).
"""

from __future__ import annotations

from typing import Any

from eatbid.mart.models import MartBuildPlan

# 검색 결과와 머리의 "최근 12달" 숫자 창이다. 업체 상세 기본 기간과 같다. 창은 이력 build의 `as_of`에서 거꾸로 센다 — 목록과 이력이
# 다른 `as_of`로 창을 자르면 같은 업체의 12달 숫자가 두 화면에서 갈린다.
FIRM_RECENT_WINDOW_MONTHS = 12

# PDR-0027 결정 2의 "주로 낸 지역" 판정 기준이다. 시군구를 가려 주는 공고(참가제한지역에 시군구 코드가 하나 이상 열린 공고)가 이 수 이상이고
# 한 시군구가 이 몫 이상이며 2순위와 동률이 아닐 때만 정한다. 정하지 못하면 null(`모름`)이다(AGENTS 3).
MAIN_AREA_MINIMUM_BASIS = 5
MAIN_AREA_MINIMUM_SHARE = 0.9

# 시도 전체 코드는 `앞 두 자리 + 000`이다. 이것은 eaT 참가제한지역 체계 하나의 소스 형식 사실이고(eligibility-area-sql.ts, ADR 0106)
# 다른 체계로 옮겨 쓰지 않는다. 시도 전체 공고는 시군구를 가려 주지 않아 분모에서 뺀다(map-design §3.4, 1차 측정의 부풀림).
FIRM_DIRECTORY_FILL_SQL = """
insert into mart.firm_directory (
  build_id, supplier_party_id, entry_build_id, latest_label, last_opened_at,
  previous_label, previous_label_last_opened_at, main_area_code_value_id, main_area_basis_count,
  frequent_organization_id, recent_entry_count, recent_award_count
)
with entry_build as (
  select build.build_id,
         build.as_of - make_interval(months => %(recent_months)s) as recent_start
    from mart.build as build
   where build.mart_name = 'firm_round_entry' and build.status = 'active'
),
recent as (
  select entry.*
    from mart.firm_round_entry as entry
    join entry_build on entry_build.build_id = entry.build_id
   where entry.opened_at >= entry_build.recent_start
),
recent_count as (
  select supplier_party_id,
         count(*) as entry_count,
         count(*) filter (where outcome = 'awarded') as award_count
    from recent
   group by supplier_party_id
),
-- 가장 많이 넣은 기관 하나다. 동률이면 더 최근에 넣은 기관, 그다음 id로 끊어 같은 build에서 늘 같은 기관이 나온다.
frequent_organization as (
  select distinct on (supplier_party_id) supplier_party_id, organization_id
    from (
      select supplier_party_id, organization_id, count(*) as entries, max(opened_at) as last_opened_at
        from recent
       group by supplier_party_id, organization_id
    ) as per_organization
   order by supplier_party_id, entries desc, last_opened_at desc, organization_id
),
area_basis as (
  select distinct recent.supplier_party_id, recent.auction_attempt_id, link.code_value_id
    from recent
    join core.auction_revision_code_value as link
      on link.auction_revision_id = recent.auction_revision_id
     and link.role = 'eligibility_area'
    join core.code_value as area on area.code_value_id = link.code_value_id
   where right(area.code, 3) <> '000'
),
area_rank as (
  select supplier_party_id, code_value_id, attempts,
         row_number() over (partition by supplier_party_id order by attempts desc, code_value_id) as position,
         lead(attempts) over (partition by supplier_party_id order by attempts desc, code_value_id) as next_attempts
    from (
      select supplier_party_id, code_value_id, count(*) as attempts
        from area_basis
       group by supplier_party_id, code_value_id
    ) as per_area
),
area_basis_count as (
  select supplier_party_id, count(distinct auction_attempt_id) as basis
    from area_basis
   group by supplier_party_id
),
main_area as (
  select area_rank.supplier_party_id,
         case
           when area_basis_count.basis >= %(area_minimum_basis)s
                and area_rank.attempts >= area_basis_count.basis * %(area_minimum_share)s
                and (area_rank.next_attempts is null or area_rank.next_attempts < area_rank.attempts)
           then area_rank.code_value_id
         end as code_value_id,
         area_basis_count.basis
    from area_rank
    join area_basis_count on area_basis_count.supplier_party_id = area_rank.supplier_party_id
   where area_rank.position = 1
),
-- 이력 창(2년) 안에서 상호별 마지막 관측이다. 지금 상호와 다른 가장 최근 상호가 이전 상호다.
window_label as (
  select entry.supplier_party_id, entry.supplier_label, max(entry.opened_at) as last_opened_at
    from mart.firm_round_entry as entry
    join entry_build on entry_build.build_id = entry.build_id
   where entry.supplier_label is not null
   group by entry.supplier_party_id, entry.supplier_label
)
select
  %(build_id)s::bigint,
  party.supplier_party_id,
  (select build_id from entry_build),
  last_label.supplier_label,
  last_bid.opened_at,
  previous.supplier_label,
  previous.last_opened_at,
  main_area.code_value_id,
  main_area.basis,
  frequent_organization.organization_id,
  -- 이력 build가 없으면 창 안 숫자를 모른다(null). 이력 build가 있는데 줄이 없으면 그 창에 넣은 공고가 0건이다.
  case when exists (select 1 from entry_build) then coalesce(recent_count.entry_count, 0) end,
  case when exists (select 1 from entry_build) then coalesce(recent_count.award_count, 0) end
from core.supplier_party as party
-- 마지막 투찰과 지금 상호는 창 밖 업체에도 있어야 해서 core에서 읽는다. `(supplier_party_id, opened_at)` 색인을 거꾸로 탄다. 같은
-- 개찰 시각에 개정본마다 다시 쌓인 행은 최신 개정본 순서(`observation_id`, ADR 0065)·앞 순번으로 끊어 build마다 같은 줄을 고른다.
left join lateral (
  select submission.opened_at
    from core.bid_submission as submission
   where submission.supplier_party_id = party.supplier_party_id
     and submission.opened_at is not null
   order by submission.opened_at desc, submission.observation_id desc, submission.auction_revision_id desc,
            submission.roster_ordinal
   limit 1
) as last_bid on true
-- 지금 상호는 상호가 적힌 가장 최근 줄이다. 마지막 투찰 줄의 상호 칸이 비었다고 이름을 잃으면 그 업체를 이름으로 찾지 못한다.
left join lateral (
  select btrim(submission.supplier_label) as supplier_label
    from core.bid_submission as submission
   where submission.supplier_party_id = party.supplier_party_id
     and submission.opened_at is not null
     and nullif(btrim(submission.supplier_label), '') is not null
   order by submission.opened_at desc, submission.observation_id desc, submission.auction_revision_id desc,
            submission.roster_ordinal
   limit 1
) as last_label on true
left join lateral (
  select window_label.supplier_label, window_label.last_opened_at
    from window_label
   where window_label.supplier_party_id = party.supplier_party_id
     -- 상호를 한 번도 관측하지 못했으면 무엇이 "이전"인지도 모른다.
     and last_label.supplier_label is not null
     and window_label.supplier_label is distinct from last_label.supplier_label
   order by window_label.last_opened_at desc, window_label.supplier_label
   limit 1
) as previous on true
left join recent_count on recent_count.supplier_party_id = party.supplier_party_id
left join frequent_organization on frequent_organization.supplier_party_id = party.supplier_party_id
left join main_area on main_area.supplier_party_id = party.supplier_party_id
"""


def fill_firm_directory(connection: Any, *, plan: MartBuildPlan, build_id: int) -> int:
    """이 build에 업체 목록을 전량 적재하고 행 수를 돌려준다. 활성 이력 build가 없어도 머리(상호·마지막 투찰)는 만든다."""
    del plan  # 창은 이력 build의 `as_of`에서 센다. 목록 build의 `as_of`로 자르면 두 표의 12달이 갈린다.
    with connection.cursor() as cursor:
        cursor.execute(
            FIRM_DIRECTORY_FILL_SQL,
            {
                "build_id": build_id,
                "recent_months": FIRM_RECENT_WINDOW_MONTHS,
                "area_minimum_basis": MAIN_AREA_MINIMUM_BASIS,
                "area_minimum_share": MAIN_AREA_MINIMUM_SHARE,
            },
        )
        return cursor.rowcount
