"""모듈 책임: 업체 회차 build 하나의 줄에서 지난달까지 12달을 업체마다 한 줄로 세는 규칙(`mart.firm_period_summary`)을 소유한다(ADR 0157).

회차 줄 셈(`firm_round.py`)과 나눈 까닭은 바뀌는 이유가 달라서다. 줄은 "그 업체에게 그 공고가 무엇이었나"이고 합계는 "그 줄을 12달로 어떻게 세는가"다.
낙찰, 하한 위아래, 참여 수는 같은 build의 줄에서만 읽는다. 지역과 품목, 낙찰 금액은 줄에 없어 그 공고의 최신 개정본에서 읽는다.

세는 공고는 낙찰과 하한 위아래가 정해진 것뿐이다. 유찰과 결과를 모르는 공고는 낙찰을 견줄 수 없어 투찰 수에도 넣지 않는다.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from eatbid.core.auction_items import read_item_label
from eatbid.core.seat_area import NOTICE_AREA_ROLE, seat_area_code_of
from eatbid.learned_pick.target_notice import TARGET_FLOOR_RATE
from eatbid.mart.latest_revision import latest_revision_order
from eatbid.mart.plausibility import (
    PLAUSIBLE_FLOOR_RATE_MAX,
    PLAUSIBLE_FLOOR_RATE_MIN,
)
from eatbid.source.eat.code_schemes import AUCTION_ITEM_SCHEME, ELIGIBILITY_AREA

_KST = ZoneInfo("Asia/Seoul")


def summary_period(as_of: datetime) -> tuple[date, date]:
    """`as_of`(KST)가 든 달의 앞 12달이다. 첫날과 끝날을 모두 포함한다.

    이번 달을 넣지 않는 까닭은 달 안에서 수가 날마다 바뀌지 않게 하려는 것이다. 업체에 보낸 기록과 화면의 수가 같은 달 안에서는 같다.
    """
    this_month = as_of.astimezone(_KST).date().replace(day=1)
    return this_month.replace(year=this_month.year - 1), this_month - timedelta(days=1)


# 운영자가 정한 높은 투찰 배수다. 정하지 않았으면 줄이 없고, 그때는 높은 투찰을 세지 않는다(0이 아니라 null).
_HIGH_BID_MULTIPLIER_SQL = """
select high_bid_floor_multiplier
  from app.operator_firm_list_rule_change
 order by operator_firm_list_rule_change_id desc
 limit 1
"""

# 기간에 개찰한 공고에 적힌 품목 글이다. 서로 다른 글은 많지 않아 한 번만 읽어 아래 셈에 넘긴다.
_ITEM_LABELS_SQL = """
select distinct revision.source_category_label
  from core.auction_revision as revision
 where revision.opened_at >= %(period_from)s::date::timestamp at time zone 'Asia/Seoul'
   and revision.opened_at < (%(period_through)s::date + 1)::timestamp at time zone 'Asia/Seoul'
   and revision.source_category_label is not null
"""

# 이 build의 줄을 `(select ...)`로 고르는 까닭은 어림 때문이다. 방금 넣은 build 번호를 값으로 주면 통계에 없는 값이라 planner가 한 줄로 어림하고, 수백만
# 줄을 한 줄씩 잇는 계획을 고른다. 하위 질의로 물으면 보통 build 하나의 크기로 어림한다.
#
# 높은 투찰은 기초금액 대비 투찰률을 하한율에 배수를 곱한 값과 견준다. 하한율은 예정가격 대비라 기준이 다르지만, 투찰할 때 업체가 아는 금액은 기초금액뿐이라
# 얼마나 높게 넣었는지는 이쪽이 말한다. 값을 고르는 규칙의 하한 배수(`bid-position-rule.ts`)도 같은 식이다.
#
# 추천을 받을 수 있는 공고는 값을 내는 쪽이 정한 하한율(`TARGET_FLOOR_RATE`)의 공고다. 여기에 숫자를 다시 적으면 값을 내는 하한율이 늘 때 이 셈만 옛
# 범위에 남는다. 하한율을 모르는 공고는 어느 쪽인지 말할 수 없어 따로 센다.
#
# `mix`는 (업체, 공고의 지역들, 공고의 품목)마다 한 번만 센 것이다. 지역과 품목을 따로 세려고 줄을 세 번 훑지 않고, 여기서 한 번 줄인 것을 나눠 더한다.
#
# 바로 다음 값은 낙찰 값 이상으로 넣은 하한 위 투찰 가운데 가장 낮은 값이다. 같은 값이 여럿이면 모두 센다.
#
# 품목은 코드 연결이 아니라 공고에 적힌 글에서 읽는다. 코드 연결은 2026-08 개찰분까지 비어 있는 달이 있어(#496) 12달을 세면 뒤의 몇 달만 본 수가 된다. 글을
# 원자로 가르는 규칙은 투영과 같은 `read_item_label` 하나다.
#
# 지역이 여럿인 공고는 열린 자리마다 한 번씩 센다. 시군구로 나누는 도의 `전체`는 자리 하나가 아니라서 세지 않는다.
FIRM_PERIOD_SUMMARY_FILL_SQL = f"""
insert into mart.firm_period_summary (
  build_id, supplier_party_id, period_from_kst, period_through_kst, supplier_label,
  bid_count, awarded_count, average_award_count, next_rank_count, below_floor_count,
  awarded_amount, currency, last_opened_at,
  high_bid_floor_multiplier, high_bid_count, high_bid_awarded_count, high_bid_average_award_count,
  recommendable_bid_count, unknown_floor_bid_count,
  seat_area_code_value_ids, main_area_code_value_id, main_area_bid_count,
  single_item_bid_count, several_item_bid_count,
  first_item_code_value_id, first_item_bid_count, second_item_code_value_id, second_item_bid_count
)
with entry as not materialized (
  select round_entry.*,
         round_entry.floor_rate between {PLAUSIBLE_FLOOR_RATE_MIN} and {PLAUSIBLE_FLOOR_RATE_MAX}
           and round_entry.bid_base_rate > round_entry.floor_rate * %(high_bid_multiplier)s::numeric as high_bid
    from mart.firm_round_entry as round_entry
   where round_entry.build_id = (select %(build_id)s::bigint)
     and round_entry.opened_at >= %(period_from)s::date::timestamp at time zone 'Asia/Seoul'
     and round_entry.opened_at < (%(period_through)s::date + 1)::timestamp at time zone 'Asia/Seoul'
     and round_entry.result in ('awarded', 'above-floor', 'below-floor')
),
next_rank as (
  select entry.auction_attempt_id,
         min(entry.opened_at) as opened_at,
         min(entry.bid_base_rate) filter (
           where entry.result = 'above-floor' and entry.bid_base_rate >= entry.awarded_bid_rate
         ) as bid_base_rate
    from entry
   group by entry.auction_attempt_id
),
seat_area as materialized (
  select area.code_value_id as area_code_value_id, seat.code_value_id as seat_code_value_id
    from core.code_scheme as scheme
    join core.code_value as area on area.code_scheme_id = scheme.code_scheme_id
    join core.code_value as seat
      on seat.code_scheme_id = scheme.code_scheme_id
     and seat.code = {seat_area_code_of("area.code")}
   where scheme.namespace = %(area_scheme)s
),
item as materialized (
  select reading.label, reading.item_count, value.code_value_id
    from unnest(%(item_labels)s::text[], %(item_counts)s::int[], %(single_items)s::text[])
      as reading(label, item_count, single_item)
    left join core.code_scheme as scheme on scheme.namespace = %(item_scheme)s
    left join core.code_value as value
      on value.code_scheme_id = scheme.code_scheme_id
     and value.code = reading.single_item
),
notice as materialized (
  select next_rank.auction_attempt_id,
         next_rank.bid_base_rate as next_rank_bid_base_rate,
         won.effective_amount as awarded_amount,
         coalesce(area.seat_code_value_ids, '{{}}'::bigint[]) as seat_code_value_ids,
         coalesce(item.item_count, 0) as item_count,
         item.code_value_id as single_item_code_value_id
    from next_rank
   cross join lateral (
     select revision.auction_revision_id, revision.source_category_label
       from core.auction_revision as revision
      where revision.auction_attempt_id = next_rank.auction_attempt_id
      order by {latest_revision_order("revision")}
      limit 1
   ) as latest
    left join lateral (
     select submission.effective_amount
       from core.award_decision as award
       join core.bid_submission as submission
         on submission.auction_revision_id = award.auction_revision_id
        and submission.opened_at = next_rank.opened_at
        and submission.roster_ordinal = award.awarded_roster_ordinal
        and submission.currency = 'KRW'
      where award.auction_revision_id = latest.auction_revision_id
      limit 1
   ) as won on true
   cross join lateral (
     select array_agg(distinct seat_area.seat_code_value_id order by seat_area.seat_code_value_id) as seat_code_value_ids
       from core.auction_revision_code_value as link
       join seat_area on seat_area.area_code_value_id = link.code_value_id
      where link.auction_revision_id = latest.auction_revision_id
        and link.role = '{NOTICE_AREA_ROLE}'
   ) as area
    left join item on item.label = latest.source_category_label
),
mix as materialized (
  select entry.supplier_party_id,
         notice.seat_code_value_ids,
         least(notice.item_count, 2) as item_count,
         notice.single_item_code_value_id,
         count(*) as bid_count,
         count(*) filter (where entry.result = 'awarded') as awarded_count,
         sum(1::numeric / entry.roster_size) as average_award_count,
         count(*) filter (
           where entry.result = 'above-floor' and entry.bid_base_rate = notice.next_rank_bid_base_rate
         ) as next_rank_count,
         count(*) filter (where entry.result = 'below-floor') as below_floor_count,
         sum(notice.awarded_amount) filter (where entry.result = 'awarded') as awarded_amount,
         count(*) filter (where entry.result = 'awarded' and notice.awarded_amount is null) as unknown_amount_count,
         max(entry.opened_at) as last_opened_at,
         count(*) filter (where entry.high_bid) as high_bid_count,
         count(*) filter (where entry.high_bid and entry.result = 'awarded') as high_bid_awarded_count,
         coalesce(sum(1::numeric / entry.roster_size) filter (where entry.high_bid), 0) as high_bid_average_award_count,
         count(*) filter (where entry.floor_rate = {TARGET_FLOOR_RATE}) as recommendable_bid_count,
         count(*) filter (where entry.floor_rate is null) as unknown_floor_bid_count
    from entry
    join notice on notice.auction_attempt_id = entry.auction_attempt_id
   group by entry.supplier_party_id, notice.seat_code_value_ids, least(notice.item_count, 2),
            notice.single_item_code_value_id
),
firm as (
  select mix.supplier_party_id,
         sum(mix.bid_count) as bid_count,
         sum(mix.awarded_count) as awarded_count,
         sum(mix.average_award_count) as average_award_count,
         sum(mix.next_rank_count) as next_rank_count,
         sum(mix.below_floor_count) as below_floor_count,
         case when sum(mix.unknown_amount_count) = 0 then coalesce(sum(mix.awarded_amount), 0) end as awarded_amount,
         max(mix.last_opened_at) as last_opened_at,
         sum(mix.high_bid_count) as high_bid_count,
         sum(mix.high_bid_awarded_count) as high_bid_awarded_count,
         sum(mix.high_bid_average_award_count) as high_bid_average_award_count,
         sum(mix.recommendable_bid_count) as recommendable_bid_count,
         sum(mix.unknown_floor_bid_count) as unknown_floor_bid_count,
         coalesce(sum(mix.bid_count) filter (where mix.item_count = 1), 0) as single_item_bid_count,
         coalesce(sum(mix.bid_count) filter (where mix.item_count > 1), 0) as several_item_bid_count
    from mix
   group by mix.supplier_party_id
),
firm_area as (
  select counted.supplier_party_id,
         array_agg(counted.code_value_id order by counted.code_value_id) as code_value_ids,
         (array_agg(counted.code_value_id order by counted.bid_count desc, area.code))[1] as main_code_value_id,
         max(counted.bid_count) as main_bid_count
    from (
      select mix.supplier_party_id, seat.code_value_id, sum(mix.bid_count) as bid_count
        from mix
       cross join lateral unnest(mix.seat_code_value_ids) as seat(code_value_id)
       group by mix.supplier_party_id, seat.code_value_id
    ) as counted
    join core.code_value as area on area.code_value_id = counted.code_value_id
   group by counted.supplier_party_id
),
firm_item as (
  select counted.supplier_party_id,
         array_agg(counted.code_value_id order by counted.bid_count desc, item.code) as code_value_ids,
         array_agg(counted.bid_count order by counted.bid_count desc, item.code) as bid_counts
    from (
      select mix.supplier_party_id, mix.single_item_code_value_id as code_value_id, sum(mix.bid_count) as bid_count
        from mix
       where mix.item_count = 1
       group by mix.supplier_party_id, mix.single_item_code_value_id
    ) as counted
    join core.code_value as item on item.code_value_id = counted.code_value_id
   group by counted.supplier_party_id
)
select
  %(build_id)s::bigint,
  firm.supplier_party_id,
  %(period_from)s::date,
  %(period_through)s::date,
  label.supplier_label,
  firm.bid_count,
  firm.awarded_count,
  firm.average_award_count,
  firm.next_rank_count,
  firm.below_floor_count,
  firm.awarded_amount,
  case when firm.awarded_amount is not null then 'KRW' end,
  firm.last_opened_at,
  %(high_bid_multiplier)s::numeric,
  case when %(high_bid_multiplier)s::numeric is not null then firm.high_bid_count end,
  case when %(high_bid_multiplier)s::numeric is not null then firm.high_bid_awarded_count end,
  case when %(high_bid_multiplier)s::numeric is not null then firm.high_bid_average_award_count end,
  firm.recommendable_bid_count,
  firm.unknown_floor_bid_count,
  coalesce(firm_area.code_value_ids, '{{}}'::bigint[]),
  firm_area.main_code_value_id,
  firm_area.main_bid_count,
  firm.single_item_bid_count,
  firm.several_item_bid_count,
  firm_item.code_value_ids[1],
  firm_item.bid_counts[1],
  firm_item.code_value_ids[2],
  firm_item.bid_counts[2]
from firm
left join firm_area on firm_area.supplier_party_id = firm.supplier_party_id
left join firm_item on firm_item.supplier_party_id = firm.supplier_party_id
left join lateral (
  select recent.supplier_label
    from mart.firm_round_entry as recent
   where recent.build_id = (select %(build_id)s::bigint)
     and recent.supplier_party_id = firm.supplier_party_id
     and recent.opened_at <= firm.last_opened_at
     and recent.supplier_label is not null
   order by recent.opened_at desc, recent.auction_attempt_id desc
   limit 1
) as label on true
"""


def _known_items(label: str) -> tuple[str, ...]:
    """글에 적힌 품목이다. 모르는 낱말이 섞였으면 품목을 모르는 공고로 둔다 — 아는 것만 세면 여러 품목 공고가 한 품목 공고로 바뀐다(AGENTS 3)."""
    reading = read_item_label(label)
    return () if reading.unmapped else reading.atoms


def fill_firm_period_summary(cursor: Any, *, build_id: int, as_of: datetime) -> None:
    """이 build의 업체마다 지난달까지 12달 합계를 적재한다. 공고×업체 줄을 다 넣은 같은 트랜잭션에서 부른다."""
    period_from, period_through = summary_period(as_of)
    cursor.execute(_HIGH_BID_MULTIPLIER_SQL)
    rule = cursor.fetchone()
    cursor.execute(
        _ITEM_LABELS_SQL, {"period_from": period_from, "period_through": period_through}
    )
    items = [(label, _known_items(label)) for (label,) in cursor.fetchall()]
    cursor.execute(
        FIRM_PERIOD_SUMMARY_FILL_SQL,
        {
            "build_id": build_id,
            "period_from": period_from,
            "period_through": period_through,
            "high_bid_multiplier": None if rule is None else rule[0],
            "area_scheme": ELIGIBILITY_AREA.namespace,
            "item_scheme": AUCTION_ITEM_SCHEME,
            "item_labels": [label for label, _ in items],
            "item_counts": [len(atoms) for _, atoms in items],
            "single_items": [
                atoms[0] if len(atoms) == 1 else None for _, atoms in items
            ],
        },
    )
