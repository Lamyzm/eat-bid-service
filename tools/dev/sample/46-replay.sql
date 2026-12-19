-- 책임: 성적·결과·학교 화면의 `eatbid 값이었다면`(PDR-0034)이 dev에서도 숫자를 보이도록 개발 로그인 업체(990001)의 재생 성적 build
-- 하나를 심는다 — 달 성적(`mart.value_model_score`)과 공고마다의 재생 값(`mart.value_model_score_round`), 계산 기록 한 줄.
--
-- 표본 시장은 업체 기억 문턱(70회)에 한참 못 미쳐 dataplane 재생이 값을 내지 못한다. 그래서 값은 합성이다: 모델마다 정한 투찰률
-- 자리(K2 90.05%+, B0 90.30%, V6 90.15%)를 그 공고의 하한 기준 배수로 옮긴다. 낙찰 여부만은 지어내지 않고 그 공고의 실제 명단에서
-- 가린다 — 그 값이 하한 이상이고 다른 업체의 하한 이상 투찰보다 낮으면 땄다. 번호에서 만들므로 `dev:db reset`마다 같은 그림이다.
-- 운영의 재생 판정(예정가격 분포·eaT 올림 금액)과는 다르다. 화면 확인용 표본일 뿐 성적 숫자의 근거가 아니다.

insert into mart.build
  (build_id, mart_name, source_release_id, publication_id, calc_version, builder_version,
   region_scheme, status, as_of, started_at)
overriding system value
values
  (995005, 'value_model_score', '9e000000-0000-4000-8000-000000000201',
   '9e000000-0000-4000-8000-000000000101', 'vcr4-dev-sample', repeat('9d', 20),
   null, 'building', now() - interval '2 hours', now() - interval '2 hours');

create temporary table dev_replay_round as
with placed as (
  select distinct on (revision.auction_attempt_id)
         revision.auction_attempt_id, revision.auction_revision_id, revision.floor_rate,
         revision.planned_amount, revision.base_amount,
         date_trunc('month', revision.opened_at at time zone 'Asia/Seoul')::date as award_month
    from core.bid_submission bid
    join core.auction_revision revision using (auction_revision_id)
   where bid.supplier_party_id = 990001 and revision.floor_rate = 90.000
     and revision.planned_amount is not null and revision.base_amount > 0
   order by revision.auction_attempt_id, revision.observation_id desc, revision.auction_revision_id desc
),
modeled as (
  select placed.*, model.model_id,
         round(model.rate / placed.floor_rate * placed.planned_amount / placed.base_amount * 10000)::int as multiple
    from placed
   cross join lateral (values
     ('k2', 90.050 + (placed.auction_attempt_id % 4) * 0.050),
     ('b0', 90.300),
     ('v6', 90.150)
   ) as model(model_id, rate)
)
select modeled.*,
       -- 배수를 다시 투찰률 축으로 옮긴 값이 하한 이상이고 다른 업체의 하한 이상 투찰보다 낮으면 땄다.
       (modeled.multiple::numeric / 10000 * modeled.floor_rate * modeled.base_amount / modeled.planned_amount >= modeled.floor_rate
        and not exists (
          select 1 from core.bid_submission other
           where other.auction_revision_id = modeled.auction_revision_id
             and other.supplier_party_id is distinct from 990001
             and other.bid_rate >= modeled.floor_rate
             and other.bid_rate <= modeled.multiple::numeric / 10000 * modeled.floor_rate * modeled.base_amount / modeled.planned_amount
        )) as awarded
  from modeled;

insert into mart.value_model_score_round
  (build_id, supplier_party_id, auction_attempt_id, auction_revision_id, award_month_kst, model_id,
   multiple_ten_thousandths, replay_awarded, in_sample, computed_in_build_id, source_release_id, publication_id,
   calc_version, computed_at)
select 995005, 990001, auction_attempt_id, auction_revision_id, award_month, model_id, multiple, awarded, false,
       995005, '9e000000-0000-4000-8000-000000000201', '9e000000-0000-4000-8000-000000000101', 'vcr4-dev-sample',
       now() - interval '2 hours'
  from dev_replay_round;

-- 달 성적은 공고 줄의 합이다. 기대·운 구간은 표본에서 재생 낙찰과 같게 둔다(화면은 재생 낙찰만 센다).
insert into mart.value_model_score
  (build_id, supplier_party_id, award_month_kst, model_id, model_version, source, outcome,
   auction_count, expected_wins, replay_wins, expected_amount, replay_amount,
   actual_expected_wins, actual_replay_wins, actual_expected_amount, actual_replay_amount,
   wins_difference_low, wins_difference_high, amount_difference_low, amount_difference_high,
   computed_in_build_id, source_release_id, publication_id, calc_version, computed_at)
select 995005, 990001, award_month, model_id, model_id || '-dev-sample', 'replay', 'computed',
       count(*), count(*) filter (where awarded), count(*) filter (where awarded), 0, 0,
       0, 0, 0, 0, 0, 0, 0, 0,
       995005, '9e000000-0000-4000-8000-000000000201', '9e000000-0000-4000-8000-000000000101', 'vcr4-dev-sample',
       now() - interval '2 hours'
  from dev_replay_round
 group by award_month, model_id;

insert into mart.value_model_score_target
  (build_id, supplier_party_id, computed_in_build_id, from_month_kst, to_month_kst,
   read_seconds, compute_seconds, source_release_id, publication_id, calc_version, computed_at)
select 995005, 990001, 995005, min(award_month), max(award_month), 1, 1,
       '9e000000-0000-4000-8000-000000000201', '9e000000-0000-4000-8000-000000000101', 'vcr4-dev-sample',
       now() - interval '2 hours'
  from dev_replay_round;

update mart.build
   set status = 'verified', computed_at = started_at + interval '5 minutes',
       row_count = (select count(*) from mart.value_model_score score where score.build_id = 995005)
 where build_id = 995005;

update mart.build
   set status = 'active', activated_at = computed_at + interval '1 minute'
 where build_id = 995005;
