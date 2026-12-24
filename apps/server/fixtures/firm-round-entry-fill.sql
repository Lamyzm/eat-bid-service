-- apps/dataplane/src/eatbid/mart/firm_round.py의 FIRM_ROUND_ENTRY_FILL_SQL 사본이다. 손으로 고치지 않는다.
-- 새로 적기: uv run --project apps/dataplane python apps/dataplane/tests/unit/test_mart_sql_for_server.py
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
   order by revision.auction_attempt_id, revision.observation_id desc, revision.auction_revision_id desc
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
            - interval '24 months')::date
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
    when in_period.comparable and abs(picked.bid_rate) < 10000
    then round(picked.bid_rate * in_period.planned_amount / in_period.base_amount, 4)
  end,
  case
    when in_period.comparable and in_period.floor_rate is not null
    then round(in_period.floor_rate * in_period.planned_amount / in_period.base_amount, 4)
  end,
  case
    when in_period.comparable and abs(award.awarded_rate) < 10000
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
