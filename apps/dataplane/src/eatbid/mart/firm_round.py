"""모듈 책임: 업체 상세가 읽는 공고×업체 이력 줄(`mart.firm_round_entry`)을 한 build에 전량으로 만드는 셈 규칙을 소유한다(ADR 0099).

업체 상세의 모든 칸은 업체 하나의 줄 범위를 그 자리에서 센다. 그래서 여기서 정하는 것은 "그 업체에게 그 공고가 무엇이었나"
하나다 — 어느 개정본의 명단인지, 그 업체의 어느 투찰을 대표로 싣는지, 결과 갈래, 기초금액 대비 값이다.

낙찰자 판정은 회차 요약(`org_round_summary.py`)과 같은 규칙이다. 최신 개정본(`latest_revision_order`)에 붙은 낙찰 결정 하나를
그 공고의 낙찰로 읽는다. 두 mart가 같은 공고에 다른 낙찰자를 내면 업체 상세와 학교 페이지가 서로 다른 사실을 말한다
(ADR 0099 결정 2). 낙찰자를 회차 요약 build에서 조인해 읽지 않는 것은 그 mart가 하루 네 번 다시 만들어져 이 build와 시각이
달라서다. 같은 규칙인지는 통합 시험이 두 build를 같은 core에서 만들어 맞대어 본다.
"""

from __future__ import annotations

from typing import Any

from eatbid.mart.firm_period import fill_firm_period_summary
from eatbid.mart.latest_revision import latest_revision_order
from eatbid.mart.models import MartBuildPlan
from eatbid.mart.plausibility import (
    COMPARABLE_PLANNED_TO_BASE_MAX,
    COMPARABLE_PLANNED_TO_BASE_MIN,
    IMPLAUSIBLE_OPENING_GAP_DAYS,
    PLAUSIBLE_BID_RATE_LIMIT,
)

# 줄을 싣는 기간이다. 개찰 시각의 KST 날짜로 build `as_of` 날짜까지(포함) 거슬러 N달이다(참가제한지역 mart와 같은 경계 식).
# 업체 상세의 기간 고르기가 12달·2년이라 그보다 오랜 줄은 아무도 읽지 않는다(넓히면 새 calc_version). 크기 문은 ADR 0099의
# Consequences가 소유한다 — 사본이 5GB를 넘거나 빌드가 10분을 넘으면 12달로 줄인다.
ROW_PERIOD_MONTHS = 24

# 업체의 대표 투찰은 낙찰된 투찰이 먼저이고, 그다음 원천 순위(`rank`), 명단 순번이다. 한 업체가 한 공고에 여러 번 낸 회차는
# 대표 하나의 값을 싣고 낸 수를 `submission_count`로 남긴다 — 여러 값을 평균하면 실제로 낸 적 없는 값이 생긴다.
#
# 결과 갈래는 표의 `firm_round_entry_result_allowed`다. 낙찰 결정이 이 업체면 `awarded`, 결정이 없으면 `not-awarded`(명단은
# 있으므로 유찰 등)다. 다른 업체가 낙찰이면 이 업체 투찰을 개찰 뒤 하한선과 견준다. 하한선은 예정가격 분모의 하한율이고
# 사정률도 같은 분모라 둘을 그대로 견준다 — 예정가격을 관측하지 못했거나(추첨 전 0) 하한율이 없으면 판정할 근거가 없다
# (`unknown`, 회차 요약의 `below_day_floor_count`와 같은 조건).
#
# 개찰이 공고보다 상한을 넘어 뒤인 회차는 회차 요약에서 격리하는 것과 같은 판정으로 뺀다(EAT-199). 이 표에는 격리 사유
# 열이 없어 줄을 남기면 업체 상세가 그 회차를 관측된 사실로 센다.
FIRM_ROUND_ENTRY_FILL_SQL = f"""
insert into mart.firm_round_entry (
  build_id, supplier_party_id, opened_at, auction_attempt_id, organization_id,
  award_method_code_value_id, floor_rate, item_class_code_value_id, roster_size, submission_count,
  bid_base_rate, day_floor_bid_rate, awarded_bid_rate, result, winner_supplier_party_id, supplier_label
)
with latest as (
  select distinct on (revision.auction_attempt_id)
         revision.auction_revision_id,
         revision.auction_attempt_id,
         revision.announced_at,
         revision.opened_at,
         revision.floor_rate,
         revision.base_amount,
         revision.planned_amount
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
  picked.supplier_party_id,
  in_period.opened_at,
  in_period.auction_attempt_id,
  purchaser.organization_id,
  award_method.code_value_id,
  in_period.floor_rate,
  case when item.item_count = 1 then item.code_value_id end,
  picked.roster_size,
  picked.submission_count,
  -- 상한 밖의 사정률과 낙찰률은 값만 비운다. 줄과 하한 위아래 판정은 원 사정률로 그대로 둔다 — 줄을 지우면 그 업체가 넣은 공고 수가 준다.
  case
    when in_period.comparable and abs(picked.bid_rate) < {PLAUSIBLE_BID_RATE_LIMIT}
    then round(picked.bid_rate * in_period.planned_amount / in_period.base_amount, 4)
  end,
  case
    when in_period.comparable and in_period.floor_rate is not null
    then round(in_period.floor_rate * in_period.planned_amount / in_period.base_amount, 4)
  end,
  case
    when in_period.comparable and abs(award.awarded_rate) < {PLAUSIBLE_BID_RATE_LIMIT}
    then round(award.awarded_rate * in_period.planned_amount / in_period.base_amount, 4)
  end,
  case
    when award.supplier_party_id = picked.supplier_party_id then 'awarded'
    when award.supplier_party_id is null then 'not-awarded'
    when in_period.floor_rate is null or (in_period.planned_amount > 0) is not true then 'unknown'
    when picked.bid_rate < in_period.floor_rate then 'below-floor'
    else 'above-floor'
  end,
  award.supplier_party_id,
  picked.supplier_label
from in_period
join core.auction_organization as purchaser
  on purchaser.auction_revision_id = in_period.auction_revision_id
 and purchaser.role = 'purchaser'
-- 낙찰 결정은 개정본마다 0 또는 1줄이다(ADR 0033 §1). 회차 요약과 같이 최신 개정본의 결정만 읽는다.
left join core.award_decision as award
  on award.auction_revision_id = in_period.auction_revision_id
-- 명단은 공고마다 색인으로 찾는다. 기간 안 회차를 한 번에 조인하면 planner가 회차 수를 낮춰 보고 명단 전 분할을 훑는다
-- (참가제한지역 mart의 2026-12-14 운영 EXPLAIN). 개찰 시각을 함께 거는 것은 분할 키라서다 — 명단 줄의 `opened_at`은 같은
-- 투영이 그 개정본의 개찰 시각으로 쓴다(`postgres_roster_writer.py`). 명단 줄이 없는 공고는 업체 줄도 없다.
cross join lateral (
  select chosen.*, count(*) over () as roster_size
    from (
      select distinct on (submission.supplier_party_id)
             submission.supplier_party_id,
             submission.bid_rate,
             nullif(btrim(submission.supplier_label), '') as supplier_label,
             count(*) over (partition by submission.supplier_party_id) as submission_count
        from core.bid_submission as submission
       where submission.auction_revision_id = in_period.auction_revision_id
         and submission.opened_at = in_period.opened_at
       order by submission.supplier_party_id,
                (submission.supplier_party_id = award.supplier_party_id
                 and submission.roster_ordinal = award.awarded_roster_ordinal) desc nulls last,
                submission.rank asc nulls last,
                submission.roster_ordinal
    ) as chosen
) as picked
left join item on item.auction_revision_id = in_period.auction_revision_id
left join core.auction_revision_code_value as award_method
  on award_method.auction_revision_id = in_period.auction_revision_id
 and award_method.role = 'award_method'
"""


def fill_firm_round_entry(
    connection: Any, *, plan: MartBuildPlan, build_id: int
) -> int:
    """이 build에 공고×업체 줄을 전량 적재하고 줄 수를 돌려준다.

    `fill_build`가 연 트랜잭션 안에서 부른다 — 빌더는 받은 연결로 커서만 연다(ADR 0059 결정 1). `verify_build`는 돌려준
    수를 표에서 다시 센다. 방금 넣은 줄을 업체마다 미리 센 합계도 같은 트랜잭션에서 채운다 — 줄과 합계가 다른 build에 놓이면 같은 업체의 수가
    화면마다 달라진다(ADR 0157 결정 1).
    """
    with connection.cursor() as cursor:
        cursor.execute(
            FIRM_ROUND_ENTRY_FILL_SQL,
            {
                "build_id": build_id,
                "as_of": plan.as_of,
                "gap_days": IMPLAUSIBLE_OPENING_GAP_DAYS,
                "comparable_min": COMPARABLE_PLANNED_TO_BASE_MIN,
                "comparable_max": COMPARABLE_PLANNED_TO_BASE_MAX,
            },
        )
        row_count = int(cursor.rowcount)
        fill_firm_period_summary(cursor, build_id=build_id, as_of=plan.as_of)
        return row_count
