"""모듈 책임: 업체 조회의 공고×업체 이력 mart(`firm_round_entry`)와 그 품목 다리표를 한 build에 전량으로 다시 만드는 계산 규칙을 소유한다.

업체 상세의 모든 칸(요약·월별·값 점·학교·가져간 업체·넣은 공고 표)과 공고 상세의 "이 기관 지난 낙찰"이 이 한 표를 그 자리에서 센다.
칸마다 집계 표를 따로 두지 않는 이유는 ADR 0099 Rejected alternatives에 있다. 낙찰자·결과 판정은 여기 한 곳만 하고 서버·웹은 다시
판정하지 않는다(ADR 0099 결정 2).
"""

from __future__ import annotations

from typing import Any

from eatbid.mart.models import MartBuildPlan
from eatbid.mart.plausibility import (
    COMPARABLE_PLANNED_TO_BASE_MAX,
    COMPARABLE_PLANNED_TO_BASE_MIN,
    IMPLAUSIBLE_OPENING_GAP_DAYS,
)
from eatbid.mart.round_award import LATEST_AWARD_JOIN, LATEST_REVISION_CTE

# 이력 창이다. 업체 상세의 기간 고르기(최근 12달·최근 2년)의 긴 쪽과 같다. 줄이면 화면의 `최근 2년`이 거짓이 되므로 화면 계약과 함께
# 바꾼다(ADR 0099 Consequences의 크기 문).
FIRM_ENTRY_WINDOW_MONTHS = 24

# 기초금액 대비 %로 옮긴 값이 이 밖이면 값을 만들지 않는다(null). 사정률(`SAJEONG_PCT`)은 상한이 없고 정수부 12자리까지 관측돼
# 열(numeric(9,4))을 넘치면 build 전체가 실패한다(EAT-365와 같은 꼴). 1000%는 정상 투찰의 열 배라 화면이 말할 값이 아니다.
# 0·음수·110% 초과를 점 그림에서 빼는 것은 화면 몫이고 여기서는 열이 담을 수 있는지만 본다.
BASE_RELATIVE_STORABLE_MAX = 1000

# 결과 판정의 순서가 곧 규칙이다.
# 1. eaT가 이 업체를 낙찰로 적었으면 낙찰이다(`award_decision`, `BID_STT` 002).
# 2. 철회 행은 그 값이 하한 위인지 아래인지 말하지 않는다 — 모름이다.
# 3. 명단을 관측했는데 낙찰 행이 없으면 eaT가 낙찰 없이 닫은 공고다(유찰). 이 줄이 있다는 것 자체가 명단을 관측했다는 뜻이다.
# 4. 하한율이나 예정가격을 관측하지 못했으면 하한 위·아래를 가를 수 없다 — 모름이다. core의 예정가격은 null 아니면 양수라
#    (`auction_revision_planned_amount_positive`) `> 0` 하나로는 null을 거르지 못한다 — 삼값 논리에서 `not (null > 0)`은 참이 아니다.
# 5. 나머지는 관측 사정률과 관측 하한율의 비교다. 회차 요약의 `below_day_floor_count`와 같은 부등식이다.
FIRM_ROUND_ENTRY_FILL_SQL = f"""
insert into mart.firm_round_entry (
  build_id, supplier_party_id, auction_attempt_id, auction_revision_id, organization_id,
  opened_at, award_method_code_value_id, floor_rate, base_relative_rate, outcome,
  floor_line_base_relative, winner_supplier_party_id, awarded_base_relative_rate,
  observed_roster_size, supplier_label
)
with {LATEST_REVISION_CTE.strip()},
windowed as (
  select latest.*,
         -- 예정가격과 기초금액이 같은 것을 센 금액일 때만 기초금액 축으로 옮긴다(plausibility.py).
         (latest.planned_amount > 0
          and latest.base_amount > 0
          and latest.planned_amount >= latest.base_amount * %(comparable_min)s
          and latest.planned_amount <= latest.base_amount * %(comparable_max)s) as comparable
    from latest
   -- 창은 KST 달력이 아니라 `as_of`에서 거꾸로 센 시각이다. 같은 `as_of`면 같은 창이다.
   where latest.opened_at >= %(as_of)s::timestamptz - make_interval(months => %(window_months)s)
     and latest.opened_at <= %(as_of)s::timestamptz
     -- 회차 요약이 발표하는 회차와 같은 모집단이다. 공고 시각·기초금액이 없는 개정본과 개찰이 공고보다 상한을 넘어 늦은
     -- 격리 회차는 세지 않는다(AGENTS 3, EAT-199). 격리 사실은 회차 요약의 `quarantine_reason`과 제외 원장에 남는다.
     and latest.announced_at is not null
     and latest.base_amount is not null
     and latest.opened_at <= latest.announced_at + make_interval(days => %(gap_days)s)
)
select
  %(build_id)s::bigint,
  entry.supplier_party_id,
  latest.auction_attempt_id,
  latest.auction_revision_id,
  purchaser.organization_id,
  latest.opened_at,
  award_method.code_value_id,
  latest.floor_rate,
  case
    when latest.comparable and entry.bid_rate >= 0
         and entry.bid_rate * latest.planned_amount / latest.base_amount < %(storable_max)s
    then round(entry.bid_rate * latest.planned_amount / latest.base_amount, 4)
  end,
  case
    when award.supplier_party_id = entry.supplier_party_id then 'awarded'
    when entry.withdrawal_code = 'Y' then 'unknown'
    when award.auction_revision_id is null then 'failed'
    when latest.floor_rate is null or coalesce(latest.planned_amount, 0) <= 0 then 'unknown'
    when entry.bid_rate < latest.floor_rate then 'below_floor'
    else 'above_floor'
  end,
  case
    when latest.floor_rate is not null and latest.comparable
    then round(latest.floor_rate * latest.planned_amount / latest.base_amount, 4)
  end,
  award.supplier_party_id,
  case
    when latest.comparable and award.awarded_rate >= 0
         and award.awarded_rate * latest.planned_amount / latest.base_amount < %(storable_max)s
    then round(award.awarded_rate * latest.planned_amount / latest.base_amount, 4)
  end,
  entry.observed_roster_size,
  nullif(btrim(coalesce(entry.supplier_label, '')), '')
from windowed as latest
-- 명단은 개정본마다 한 번 색인으로 읽는다. `opened_at`을 함께 거는 이유는 투찰 행이 개찰 연도 파티션이라서다 — 투영이 개정본의
-- 개찰 시각을 투찰 행에 그대로 복사하므로(`postgres_roster_writer.py`) 같은 값이고, 이 조건이 없으면 planner가 모든 연도 파티션을
-- 훑어 정렬한다(2026-12-11 운영 계획, 투찰 행 약 9,600만).
-- 한 명단에 같은 업체가 두 줄이면(계정 둘) 철회하지 않은 줄 가운데 앞 순번 한 줄만 이 업체의 값으로 센다 — 앞 줄이 철회라는 이유로
-- 뒤의 정상 투찰을 버리고 `모름`으로 두지 않는다. 명단 크기는 거르기 전 줄 수다(창 함수는 distinct 앞에
-- 계산된다).
cross join lateral (
  select distinct on (submission.supplier_party_id)
         submission.supplier_party_id,
         submission.bid_rate,
         submission.supplier_label,
         withdrawal.code as withdrawal_code,
         count(*) over () as observed_roster_size
    from core.bid_submission as submission
    left join core.code_value as withdrawal
      on withdrawal.code_value_id = submission.withdrawal_code_value_id
   where submission.auction_revision_id = latest.auction_revision_id
     and submission.opened_at = latest.opened_at
   order by submission.supplier_party_id, (withdrawal.code = 'Y') is true, submission.roster_ordinal
) as entry
join core.auction_organization as purchaser
  on purchaser.auction_revision_id = latest.auction_revision_id
 and purchaser.role = 'purchaser'
{LATEST_AWARD_JOIN.strip()}
left join core.auction_revision_code_value as award_method
  on award_method.auction_revision_id = latest.auction_revision_id
 and award_method.role = 'award_method'
"""

# 품목은 공고의 속성이라 이 build의 공고마다 한 벌이다. 코드는 정규화가 개정본에 단 품목 코드(`role = 'item'`)를 그대로 옮긴다 — 라벨을
# 다시 쪼개지 않는다. 그 코드는 2026-09 개찰분부터 있고, 없는 공고는 행이 없다(`모름`).
FIRM_ROUND_ITEM_FILL_SQL = """
insert into mart.firm_round_item (build_id, auction_attempt_id, item_code_value_id)
select distinct %(build_id)s::bigint, entry.auction_attempt_id, item.code_value_id
  from (
    select distinct auction_attempt_id, auction_revision_id
      from mart.firm_round_entry
     where build_id = %(build_id)s
  ) as entry
  join core.auction_revision_code_value as item
    on item.auction_revision_id = entry.auction_revision_id
   and item.role = 'item'
"""


def fill_firm_round_entry(
    connection: Any, *, plan: MartBuildPlan, build_id: int
) -> int:
    """이 build에 업체 이력과 품목 다리를 전량 적재하고 이력 행 수를 돌려준다.

    품목 다리는 이력 행 수를 바꾸지 않으므로 `verify_build`의 행 수 검증과 어긋나지 않는다.
    """
    with connection.cursor() as cursor:
        cursor.execute(
            FIRM_ROUND_ENTRY_FILL_SQL,
            {
                "build_id": build_id,
                "as_of": plan.as_of,
                "window_months": FIRM_ENTRY_WINDOW_MONTHS,
                "gap_days": IMPLAUSIBLE_OPENING_GAP_DAYS,
                "comparable_min": COMPARABLE_PLANNED_TO_BASE_MIN,
                "comparable_max": COMPARABLE_PLANNED_TO_BASE_MAX,
                "storable_max": BASE_RELATIVE_STORABLE_MAX,
            },
        )
        row_count = cursor.rowcount
        cursor.execute(FIRM_ROUND_ITEM_FILL_SQL, {"build_id": build_id})
        return row_count
