-- apps/dataplane/src/eatbid/mart/org_round_summary.py의 ORG_ROUND_SUMMARY_FILL_SQL 사본이다. 손으로 고치지 않는다.
-- 새로 적기: uv run --project apps/dataplane python apps/dataplane/tests/unit/test_mart_round_summary_sql_for_server.py
insert into mart.org_round_summary (
  build_id, auction_attempt_id, auction_revision_id, organization_id,
  item_label, announced_at, opened_at, floor_rate,
  award_method_code_value_id, base_amount, planned_amount, currency,
  awarded_assessment_rate, runner_up_assessment_rate,
  day_floor_amount, day_floor_bid_rate, awarded_bid_rate,
  list_count, below_day_floor_count, withdrawn_count, withdrawal_cohort_age_days,
  region_sido_code_value_id, region_sigungu_code_value_id,
  winner_supplier_party_id, supersedes_attempt_id, lineage_status, opened_month_kst,
  quarantine_reason, result_visible_at
)
with region_axis_enforced as (
  select exists (
    select 1
      from core.code_release as release
      join core.code_scheme as scheme
        on scheme.code_scheme_id = release.code_scheme_id
     where scheme.namespace = %(region_scheme)s
  ) as enforced
),
region_translation as (
  select value.code_value_id as source_code_value_id,
         case
           when not region_axis_enforced.enforced then value.code_value_id
           when scheme.namespace = %(region_scheme)s then value.code_value_id
           else mapped.target_code_value_id
         end as region_code_value_id
    from core.code_value as value
    join core.code_scheme as scheme
      on scheme.code_scheme_id = value.code_scheme_id
    cross join region_axis_enforced
    left join (
      select mapping.from_code_value_id as source_code_value_id,
             min(mapping.to_code_value_id) as target_code_value_id
        from core.code_mapping as mapping
        join core.code_value as target
          on target.code_value_id = mapping.to_code_value_id
        join core.code_scheme as target_scheme
          on target_scheme.code_scheme_id = target.code_scheme_id
       where target_scheme.namespace = %(region_scheme)s
         and mapping.relation = 'exact'
       group by mapping.from_code_value_id
      having count(distinct mapping.to_code_value_id) = 1
    ) as mapped
      on mapped.source_code_value_id = value.code_value_id
),
-- 이 build가 채워지는 동안 아직 활성인 앞 build와 그 build가 core를 읽은 시각이다. 없으면 한 줄의 null이라 아래 cross join이 행을
-- 지우지 않는다. 활성 build는 하나라 두 max가 같은 줄에서 나온다.
previous as (
  select max(build_id) as build_id,
         max(coalesce(fill_started_at, started_at)) as read_at
    from mart.build
   where mart_name = 'org_round_summary' and status = 'active'
),
arrival as materialized (
  select revision.auction_attempt_id,
         min(published.published_at) as published_at
    from (
      select publication.publication_id,
             date_trunc(
               'milliseconds',
               greatest(publication.activated_at, publication.projection_progressed_at)
             ) as published_at
        from previous
        join ingest.publication as publication
          on publication.status in ('projecting', 'published')
         and greatest(publication.activated_at, publication.projection_progressed_at)
             >= previous.read_at - interval '10 minutes'
        join ingest.run as run
          on run.run_id = publication.run_id
         and run.mode in ('poll-results', 'poll-open', 'daily-reconcile')
    ) as published
    cross join lateral (
      select member.normalized_record_id
        from ingest.publication_record as member
       where member.publication_id = published.publication_id
      offset 0
    ) as member
    cross join lateral (
      select observed.auction_attempt_id
        from core.auction_revision as observed
       where observed.normalized_record_id = member.normalized_record_id
         and observed.roster_submission_count > 0
      offset 0
    ) as revision
   group by revision.auction_attempt_id
),
latest as (
  select distinct on (revision.auction_attempt_id)
         revision.auction_revision_id,
         revision.auction_attempt_id,
         revision.announced_at,
         revision.opened_at,
         revision.floor_rate,
         revision.base_amount,
         revision.planned_amount,
         revision.currency,
         revision.source_category_label,
         revision.lineage_observed
    from core.auction_revision as revision
   order by revision.auction_attempt_id, revision.observation_id desc, revision.auction_revision_id desc
),
roster as (
  select latest.auction_revision_id,
         count(*) as list_count,
         count(*) filter (
           where latest.floor_rate is not null and submission.bid_rate < latest.floor_rate
         ) as below_day_floor_count,
         count(*) filter (where withdrawal.code = 'Y') as withdrawn_count
    from latest
    join core.bid_submission as submission
      on submission.auction_revision_id = latest.auction_revision_id
    left join core.code_value as withdrawal
      on withdrawal.code_value_id = submission.withdrawal_code_value_id
   group by latest.auction_revision_id
)
select
  %(build_id)s::bigint,
  latest.auction_attempt_id,
  latest.auction_revision_id,
  purchaser.organization_id,
  -- 관측 라벨은 그대로 싣는다. 원자 코드는 열이 아니라 다리표 `org_round_summary_item`이며 `_fill_items`가
  -- 같은 라벨을 `read_item_label`로 읽어 채운다(EAT-256).
  nullif(btrim(coalesce(latest.source_category_label, '')), ''),
  latest.announced_at,
  latest.opened_at,
  latest.floor_rate,
  award_method.code_value_id,
  latest.base_amount,
  latest.planned_amount,
  latest.currency,
  award.awarded_rate,
  award.runner_up_rate,
  case
    when latest.floor_rate is not null and latest.planned_amount > 0
    then floor(latest.floor_rate / 100 * latest.planned_amount * 100) / 100
  end,
  case
    when latest.floor_rate is not null and latest.planned_amount > 0
         and latest.base_amount > 0
         and latest.planned_amount >= latest.base_amount * %(comparable_min)s
         and latest.planned_amount <= latest.base_amount * %(comparable_max)s
    then round(latest.floor_rate * latest.planned_amount / latest.base_amount, 4)
  end,
  case
    when abs(award.awarded_rate) < 10000 and latest.planned_amount > 0
         and latest.base_amount > 0
         and latest.planned_amount >= latest.base_amount * %(comparable_min)s
         and latest.planned_amount <= latest.base_amount * %(comparable_max)s
    then round(award.awarded_rate * latest.planned_amount / latest.base_amount, 4)
  end,
  roster.list_count,
  case
    when latest.floor_rate is not null and latest.planned_amount > 0
    then roster.below_day_floor_count
  end,
  roster.withdrawn_count,
  case
    when latest.opened_at is not null
    then (
      (%(as_of)s::timestamptz at time zone 'Asia/Seoul')::date
      - (latest.opened_at at time zone 'Asia/Seoul')::date
    )
  end,
  -- 선언한 체계로 번역되지 않는 지역 코드는 null이다. 코드가 있는 척하면 화면이 다른 체계의 구역을
  -- 이 build의 구역으로 읽는다(ADR 0035 결정 7, `open_auction_snapshot`과 같은 판정).
  province_axis.region_code_value_id,
  district_axis.region_code_value_id,
  award.supplier_party_id,
  parent.to_auction_attempt_id,
  -- `lineage` 블록이 있는 계약으로 정규화된 회차만 사슬을 관측한 것이다. 그 블록이 없는 계약의
  -- 회차는 "사슬 없음"이 아니라 "모름"이며, 둘을 한 값으로 숨기지 않는다.
  case when latest.lineage_observed then 'observed' else 'unknown' end,
  case
    when latest.opened_at is not null
    then date_trunc('month', latest.opened_at at time zone 'Asia/Seoul')::date
  end,
  -- 개찰이 공고보다 상한(일)을 넘어 뒤인 회차는 관측된 사실로 발표하지 않는다. 행은 남겨 무엇이 왜 격리됐는지
  -- 보이게 하고, 화면 조회가 이 열로 거른다(AGENTS 3, EAT-199). 계보(lineage_status)와는 다른 사실이다.
  case
    when latest.opened_at is not null
         and latest.opened_at > latest.announced_at + make_interval(days => %(gap_days)s)
    then %(quarantine_reason)s
  end,
  -- 결과(명단)가 화면에 처음 보인 시각이다. 앞 활성 build에서 이미 명단이 있던 회차는 그 값을 잇는다(null이면 null — 이 열이
  -- 생기기 전부터 있던 결과를 지금으로 찍지 않는다). 그 밖에 정기 수집이 명단을 실은 회차는 그 발행이 끝난 시각을 받는다. 화면은
  -- 그 발행부터 결과를 보여 왔고, 앞 build 뒤에 처음 수집한 공고도 같다(ADR 0139). 재처리나 백필이 실은 명단은 이 build가 처음 보여
  -- 준다. 앞 build에 있던 회차면 활성화 시각을 받는다(활성 전환이 `activated_at`에 `computed_at`을 적으므로 그 값을 쓴다). 앞
  -- build에 없던 회차면 지난 회차를 새로 들인 것이라 모름(null)이다 — 지금으로 찍으면 지난 결과 수천 건이 오늘 들어온 것으로 보인다.
  -- 앞 활성 build가 없는 첫 build도 모두 null이다(AGENTS 3).
  case
    when roster.list_count is null then null
    when prior.list_count is not null then prior.result_visible_at
    when arrival.published_at is not null then arrival.published_at
    when prior.auction_attempt_id is not null then %(visible_at)s::timestamptz
  end
from latest
cross join previous
left join mart.org_round_summary as prior
  on prior.build_id = previous.build_id
 and prior.auction_attempt_id = latest.auction_attempt_id
left join arrival on arrival.auction_attempt_id = latest.auction_attempt_id
join core.auction_organization as purchaser
  on purchaser.auction_revision_id = latest.auction_revision_id
 and purchaser.role = 'purchaser'
left join roster on roster.auction_revision_id = latest.auction_revision_id
left join core.award_decision as award
  on award.auction_revision_id = latest.auction_revision_id
left join core.auction_revision_code_value as award_method
  on award_method.auction_revision_id = latest.auction_revision_id
 and award_method.role = 'award_method'
left join core.auction_revision_code_value as sido
  on sido.auction_revision_id = latest.auction_revision_id
 and sido.role = 'location_sido'
left join core.auction_revision_code_value as sigungu
  on sigungu.auction_revision_id = latest.auction_revision_id
 and sigungu.role = 'location_sigungu'
left join region_translation as province_axis
  on province_axis.source_code_value_id = sido.code_value_id
left join region_translation as district_axis
  on district_axis.source_code_value_id = sigungu.code_value_id
left join lateral (
  select link.to_auction_attempt_id
    from core.auction_attempt_link as link
   where link.auction_revision_id = latest.auction_revision_id
     and link.relation = 'parent'
   order by link.auction_attempt_link_id
   limit 1
) as parent on true
where latest.announced_at is not null
  and latest.base_amount is not null
