"""모듈 책임: 참가제한지역 축의 회차 줄(`mart.eligibility_round`)을 한 build에 전량으로 만드는 셈 규칙을 소유하고 같은 build의 기간 요약을 잇는다.

회차 요약(`org_round_summary`)과 나눈 이유는 지역 체계다. 그 build의 지역 축은 eaT 공고지역이고 이 build는 eaT
참가제한지역이다. 한 build는 한 체계라 두 축을 한 build에 싣지 않는다(AGENTS 6, ADR 0106 결정 2·0121 결정 1).

셈 규칙은 ADR 0106 결정 1·2다. 그 코드를 **포함한** 공고를 그 지역 줄로 넣고(광주처럼 여러 구를 나란히 연 공고가
큰 지역에서 0건이 되지 않게), 함께 연 공고·시도 전체 제한은 줄의 표지로 따로 센다. 최신 개정본을 먼저 고르고
그 뒤에 기간으로 거른다. 가운데값은 구간 근사가 아니라 줄에서 정확히 구한다 — 조건이 붙은 숫자는 server 질의가
같은 줄에서 다시 세므로, 미리 센 요약이 그 질의와 같은 값을 내야 화면마다 숫자가 어긋나지 않는다.
"""

from __future__ import annotations

from typing import Any

from eatbid.mart.eligibility_round_summary import ROW_PERIOD_MONTHS, fill_period_summary
from eatbid.mart.latest_revision import latest_revision_order
from eatbid.mart.models import MartBuildPlan
from eatbid.mart.plausibility import (
    COMPARABLE_PLANNED_TO_BASE_MAX,
    COMPARABLE_PLANNED_TO_BASE_MIN,
    IMPLAUSIBLE_OPENING_GAP_DAYS,
)
from eatbid.mart.repository import MartBuildContractError
from eatbid.source.eat.code_schemes import ELIGIBILITY_AREA

# 결과 갈래는 화면이 숫자로 다시 가르지 않도록 여기서 한 번 정한다(표의 `eligibility_round_result_allowed`).
#
# - 낙찰은 그 공고(attempt)의 어느 개정본에든 관측된 낙찰 결정이 있는 것이다(ADR 0106 결정 2). 개정본마다 한 줄이라
#   가장 최신 관측의 결정 하나를 고른다(`award_decision`은 개정본마다 한 줄 — 공고 단위로 세지 않으면 두세 배가 된다).
# - 명단 줄이 있는데 낙찰이 없으면 유찰 등 `not-awarded`다.
# - 명단 계약이 있는 해석이 빈 명단(0줄)을 말하면 아직 결과를 못 본 것이지 결과가 없는 것이 아니다(`roster-pending`).
# - 명단 계약이 없는 옛 해석(null)이거나 계약은 줄이 있다는데 앉은 줄이 하나도 없으면 판정할 근거가 없다(AGENTS 3).
#   명단 줄은 같은 투영이 개정본과 한 트랜잭션에 쓰므로 일부만 앉은 명단은 없다고 보고 줄 수를 대조하지 않는다.
#
# 참여 업체 수는 명단의 고유 업체 수, 투찰 수는 명단 줄 수다 — 한 업체가 여러 번 낸 회차가 있다. 하한미달은 회차 요약의
# `below_day_floor_count`와 같은 부등식이고 같은 이유로 예정가격을 관측하지 못한 회차는 null이다(명단 사정률이 예정가격
# 분모의 값이라 그 회차에서는 부등식이 성립하지 않는다).
#
# 낙찰 값과 하한선은 기초금액 대비 투찰률 축이고(회차 요약 `awarded_bid_rate`·`day_floor_bid_rate`와 같은 식, 같은 반올림)
# 차이는 그 두 값의 percentage-point 차다. 예정가격과 기초금액이 같은 것을 센 금액이 아니면 둘 다 null이다(EAT-365).
#
# 품목은 최신 개정본의 품목 원자 연결(`role = 'item'`)이 정확히 하나일 때만 싣는다. 둘 이상인 라벨(`쇠고기, 돼지고기`)을
# 한 원자로 고르면 없는 사실을 만들고, 연결이 없는 회차(품목 코드가 생기기 전 마감분)는 품목 미상이다.
#
# 마감 시각은 최신 개정본 값을 그대로 싣는다. 참가 가능 지역 미리보기가 지난 창의 하루별 마감 공고 수를 core 대신 이 줄에서
# 센다(#1014, ADR 0125). 그 수는 지역 줄을 공고 단위로 다시 묶어 세므로(공고가 여러 지역에 걸림) 여기서 미리 합치지 않는다.
#
# 개찰이 공고보다 상한을 넘어 뒤인 회차는 회차 요약에서 격리하는 것과 같은 판정으로 뺀다. 이 표에는 격리 사유 열이
# 없어 줄을 남기면 화면이 그 회차를 관측된 사실로 센다(EAT-199).
ELIGIBILITY_ROUND_FILL_SQL = f"""
insert into mart.eligibility_round (
  build_id, auction_attempt_id, eligibility_area_code_value_id, opened_at, organization_id,
  award_method_code_value_id, floor_rate, item_class_code_value_id, base_amount, currency,
  participant_count, bid_count, below_floor_bid_count, result, winner_supplier_party_id,
  awarded_bid_rate, above_floor_pp, joint_area, whole_sido, deadline_at
)
with latest as (
  select distinct on (revision.auction_attempt_id)
         revision.auction_revision_id,
         revision.auction_attempt_id,
         revision.announced_at,
         revision.opened_at,
         revision.deadline_at,
         revision.floor_rate,
         revision.base_amount,
         revision.planned_amount,
         revision.currency,
         revision.roster_submission_count
    from core.auction_revision as revision
   order by revision.auction_attempt_id, {latest_revision_order("revision")}
),
in_period as (
  select latest.*,
         latest.planned_amount > 0
           and latest.base_amount > 0
           and latest.planned_amount >= latest.base_amount * %(comparable_min)s
           and latest.planned_amount <= latest.base_amount * %(comparable_max)s as comparable
    from latest
   where latest.opened_at is not null
     and latest.opened_at <= %(as_of)s::timestamptz
     and (latest.opened_at at time zone 'Asia/Seoul')::date
         > ((%(as_of)s::timestamptz at time zone 'Asia/Seoul')::date
            - interval '{ROW_PERIOD_MONTHS} months')::date
     and not (
       latest.announced_at is not null
       and latest.opened_at > latest.announced_at + make_interval(days => %(gap_days)s)
     )
),
area as (
  select link.auction_revision_id,
         link.code_value_id,
         -- `앞 두 자리 + '000'`이 그 시도의 `전체` 코드라는 것은 이 체계 하나의 소스 형식 사실이다. 서버의 지역 고르기
         -- 목록(`eligibility-area-sql.ts`)과 같은 식이다(ADR 0106 결정 1).
         value.code = left(value.code, 2) || '000' as whole_sido,
         count(*) over (partition by link.auction_revision_id) as area_count
    from in_period
    join core.auction_revision_code_value as link
      on link.auction_revision_id = in_period.auction_revision_id
     and link.role = 'eligibility_area'
    join core.code_value as value
      on value.code_value_id = link.code_value_id
    join core.code_scheme as scheme
      on scheme.code_scheme_id = value.code_scheme_id
     and scheme.namespace = %(region_scheme)s
),
-- 명단은 공고마다 색인으로 찾는다. 기간 안 회차를 한 번에 조인하면 planner가 회차 수를 열 배 넘게 낮춰 보고 명단 전 분할
-- (약 1억 줄)을 훑어 3GB를 디스크에서 정렬했다(2026-12-14 운영 읽기 전용 EXPLAIN). 개찰 시각을 함께 거는 것은 분할 키라서다 —
-- 명단 줄의 `opened_at`은 같은 투영이 그 개정본의 개찰 시각으로 쓰므로(`postgres_roster_writer.py`) 같은 값이다.
-- 명단 줄이 없으면 줄을 내지 않아 left join이 없음(null)을 준다 — 0건은 "명단이 비었다"로 읽힌다.
roster as (
  select in_period.auction_revision_id, counted.*
    from in_period
    cross join lateral (
      select count(distinct submission.supplier_party_id) as participant_count,
             count(*) as bid_count,
             count(*) filter (
               where in_period.floor_rate is not null and submission.bid_rate < in_period.floor_rate
             ) as below_floor_bid_count
        from core.bid_submission as submission
       where submission.auction_revision_id = in_period.auction_revision_id
         and submission.opened_at = in_period.opened_at
      having count(*) > 0
    ) as counted
),
award as (
  select distinct on (decision.auction_attempt_id)
         decision.auction_attempt_id,
         decision.supplier_party_id,
         decision.awarded_rate
    from in_period
    join core.award_decision as decision
      on decision.auction_attempt_id = in_period.auction_attempt_id
    join core.auction_revision as decided
      on decided.auction_revision_id = decision.auction_revision_id
   order by decision.auction_attempt_id, {latest_revision_order("decided")}
),
item as (
  select link.auction_revision_id,
         min(link.code_value_id) as code_value_id,
         count(*) as item_count
    from in_period
    join core.auction_revision_code_value as link
      on link.auction_revision_id = in_period.auction_revision_id
     and link.role = 'item'
   group by link.auction_revision_id
)
select
  %(build_id)s::bigint,
  in_period.auction_attempt_id,
  area.code_value_id,
  in_period.opened_at,
  purchaser.organization_id,
  award_method.code_value_id,
  in_period.floor_rate,
  case when item.item_count = 1 then item.code_value_id end,
  in_period.base_amount,
  case when in_period.base_amount is not null then in_period.currency end,
  roster.participant_count,
  roster.bid_count,
  case
    when roster.bid_count is not null
         and in_period.floor_rate is not null and in_period.planned_amount > 0
    then roster.below_floor_bid_count
  end,
  case
    when award.auction_attempt_id is not null then 'awarded'
    when roster.bid_count > 0 then 'not-awarded'
    when in_period.roster_submission_count = 0 then 'roster-pending'
    else 'unknown'
  end,
  award.supplier_party_id,
  case
    when award.awarded_rate is not null and in_period.comparable
    then round(award.awarded_rate * in_period.planned_amount / in_period.base_amount, 4)
  end,
  case
    when award.awarded_rate is not null and in_period.floor_rate is not null and in_period.comparable
    then round(award.awarded_rate * in_period.planned_amount / in_period.base_amount, 4)
         - round(in_period.floor_rate * in_period.planned_amount / in_period.base_amount, 4)
  end,
  area.area_count > 1,
  area.whole_sido,
  in_period.deadline_at
from in_period
join area on area.auction_revision_id = in_period.auction_revision_id
join core.auction_organization as purchaser
  on purchaser.auction_revision_id = in_period.auction_revision_id
 and purchaser.role = 'purchaser'
left join roster on roster.auction_revision_id = in_period.auction_revision_id
left join award on award.auction_attempt_id = in_period.auction_attempt_id
left join item on item.auction_revision_id = in_period.auction_revision_id
left join core.auction_revision_code_value as award_method
  on award_method.auction_revision_id = in_period.auction_revision_id
 and award_method.role = 'award_method'
"""


def fill_eligibility_round(
    connection: Any, *, plan: MartBuildPlan, build_id: int
) -> int:
    """이 build에 회차 줄과 기간 요약을 전량 적재하고 회차 줄 수를 돌려준다.

    두 표는 `fill_build`가 연 한 트랜잭션 안에서 채워진다 — 요약만 남고 줄이 없거나 그 반대인 build는 활성이 되지 않는다.
    `verify_build`는 돌려준 수를 회차 줄 표에서 다시 센다. 요약 줄 수는 지역 × 기간이라 그 검증에 들지 않는다.

    체계를 확인하는 이유: 줄의 지역 열은 build가 선언한 체계의 code value만 싣는다. 다른 체계를 선언한 plan이 오면
    조인이 아무것도 고르지 않아 빈 build가 "검증됨"으로 올라간다. 조용히 비우지 않고 끊는다(AGENTS 6).
    """
    if plan.region_scheme != ELIGIBILITY_AREA.namespace:
        raise MartBuildContractError(
            "eligibility round build must declare the eligibility-area scheme "
            f"[region_scheme={plan.region_scheme}]"
        )
    with connection.cursor() as cursor:
        cursor.execute(
            ELIGIBILITY_ROUND_FILL_SQL,
            {
                "build_id": build_id,
                "as_of": plan.as_of,
                "gap_days": IMPLAUSIBLE_OPENING_GAP_DAYS,
                "comparable_min": COMPARABLE_PLANNED_TO_BASE_MIN,
                "comparable_max": COMPARABLE_PLANNED_TO_BASE_MAX,
                "region_scheme": plan.region_scheme,
            },
        )
        row_count = cursor.rowcount
        fill_period_summary(cursor, build_id=build_id, as_of=plan.as_of)
        return row_count
