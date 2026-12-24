-- 회차 요약과 그 뒤 수집을 함께 읽는 조회를 운영 크기로 재는 합성 자료다(ADR 0140). 표마다 행 수는 `production-statistics.json`의 운영 값을 따른다.
-- 공고 204만 건, 개정본 406만 개, 회차 요약 build 둘에 408만 줄, 발행 구성원 406만 줄이다. 이름과 번호는 모두 지어낸 것이다.
--
-- 지금은 2026-12-14(월) 15:00(KST)이고 활성 build는 전날 20:40에 core를 읽었다. 오늘 build가 한 번도 서지 못한 날이라 하루 결과가 모두 core에 있다.
-- 재지 않는 표(명단 전체, 지난 개정본의 코드 다리)는 줄였다. 명단은 등록 사업장 10곳의 전 기간과 최근 30일만 있다.
set session_replication_role = replica;
select setseed(0.139);

insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy) overriding system value values
  (1, 'eat:auction-location-sido', 'aT', 'source-managed', 'effective-dated'),
  (2, 'eat:auction-location-sigungu', 'aT', 'source-managed', 'effective-dated'),
  (3, 'eat:eligibility-area', 'aT', 'source-managed', 'effective-dated'),
  (6, 'eat:organization', 'aT', 'source-managed', 'effective-dated'),
  (7, 'eat:supplier-account', 'aT', 'source-managed', 'effective-dated'),
  (85, 'eat:bid-status', 'aT', 'source-managed', 'effective-dated'),
  (87, 'eat:business-number', 'aT', 'source-managed', 'effective-dated'),
  (89, 'eat:award-method', 'aT', 'source-managed', 'effective-dated'),
  (756, 'eatbid:auction-item', 'eatbid', 'product-managed', 'effective-dated');
insert into core.code_value (code_value_id, code_scheme_id, code, valid_from, active) overriding system value
select id, scheme, code, timestamptz '2015-01-01 00:00+09', true from (
  select g as id, 1 as scheme, (10 + g)::text as code from generate_series(1, 17) g
  union all select 100 + g, 2, lpad((g * 7)::text, 5, '0') from generate_series(1, 230) g
  union all select 400 + g, 3, lpad(g::text, 2, '0') || '000' from generate_series(1, 17) g
  union all select 1301, 89, '001'
  union all select 1326, 85, '002'
  union all select 1400 + g, 756, code from unnest(array['가공식품','육류','농산물','수산물','가금류','김치류','곡류','우유류']) with ordinality as t(code, g)
  union all select 10000 + g, 6, 'B' || lpad(g::text, 9, '0') from generate_series(1, 10000) g
  union all select 30000 + g, 7, 'S' || lpad(g::text, 9, '0') from generate_series(1, 11000) g
  union all select 50000 + g, 87, (1000000000 + g * 37)::text from generate_series(1, 11000) g
) codes;
insert into core.code_label_observation (code_value_id, label, language, observed_at, observation_id)
select v.code_value_id, '합성 ' || v.code, 'und', timestamptz '2015-01-01 00:00+09' + copy * interval '200 days', v.code_value_id * 10 + copy
  from core.code_value v cross join generate_series(1, 9) copy where v.code_scheme_id in (1, 2, 3, 6);
insert into core.code_mapping (from_code_value_id, to_code_value_id, relation, valid_from, evidence_observation_id, status)
select 100 + g, ((g - 1) % 17) + 1, 'parent', timestamptz '2012-06-30 15:00+00', 1, 'reviewed' from generate_series(1, 230) g;
insert into core.organization (organization_id, type, canonical_name) overriding system value select g, 'school', null from generate_series(1, 10000) g;
insert into core.organization_identifier (organization_id, code_value_id, observation_id) select g, 10000 + g, 1 from generate_series(1, 10000) g;
insert into core.supplier_party (supplier_party_id, type, business_number_code_value_id) overriding system value
select g, 'company', 50000 + g from generate_series(1, 11000) g;
insert into core.source_supplier_account (source_supplier_account_id, supplier_party_id, source_system, account_code_value_id, observation_id) overriding system value
select g, g, 'eat', 30000 + g, 1 from generate_series(1, 11000) g;

-- 1~2,019,963은 지난 회차, 이어서 오늘 개찰 4,037건(하루 최대), 나머지 16,000건은 앞으로 열흘 안에 개찰한다. 번호는 개찰 시각 순이다.
create unlogged table measured_attempt as
select g::bigint as attempt_id, 100 + 1 + (g * 7919) % 230 as sigungu_id, ((g * 7919) % 230) % 17 + 1 as sido_id,
       1 + floor(10000 * power(random(), 1.35))::bigint as organization_id, 1 + floor(11000 * power(random(), 1.35))::bigint as winner_id, random() as draw,
       case when g <= 1860000 then timestamptz '2015-01-02 10:00+09' + (g::float8 / 1860000 * 3998)::int * interval '1 day' + (g % 9) * interval '30 minutes'
            when g <= 2019963 then timestamptz '2025-12-15 10:00+09' + ((g - 1860001)::float8 / 159963 * 363)::int * interval '1 day' + (g % 9) * interval '30 minutes'
            when g <= 2024000 then timestamptz '2026-12-14 10:00+09' + (g % 9) * interval '30 minutes'
            else timestamptz '2026-12-15 10:00+09' + ((g - 2024001) / 1600) * interval '1 day' + (g % 9) * interval '30 minutes' end as opened_at
  from generate_series(1::bigint, 2040000) g;
create unique index on measured_attempt (attempt_id);
analyze measured_attempt;

insert into core.auction_attempt (auction_attempt_id, source_system, external_bid_id) overriding system value
select attempt_id, 'eat', 'E' || lpad(attempt_id::text, 9, '0') from measured_attempt;
-- 공고마다 진행중 개정본 하나, 지난 회차는 결과 개정본(번호 + 300만)이 더 있다.
insert into core.auction_revision (auction_revision_id, auction_attempt_id, normalized_record_id, observation_id, content_sha256, display_bid_no, source_status,
  title, announced_at, deadline_at, opened_at, base_amount, planned_amount, floor_rate, currency, roster_submission_count, source_roster_size, source_category_label,
  lineage_observed) overriding system value
select copy * 3000000 + attempt_id, attempt_id, copy * 3000000 + attempt_id, copy * 3000000 + attempt_id, md5((copy * 3000000 + attempt_id)::text) || md5('r'),
       'D' || lpad(attempt_id::text, 9, '0'),
       case when copy = 0 then '진행중' when draw < 0.88 then '낙찰' when draw < 0.96 then '유찰' else '공고취소' end,
       '합성 급식 식재료 구매 공고 ' || attempt_id, opened_at - interval '7 days', opened_at - interval '1 hour', opened_at,
       (1000000 + floor(draw * 90000000))::numeric(18, 2), case when copy = 1 and draw < 0.88 then ((1000000 + floor(draw * 90000000)) * 0.998)::numeric(18, 2) end,
       case when draw < 0.72 then 90.000 else 88.000 end, 'KRW', case when copy = 0 or draw >= 0.96 then null when draw < 0.88 then 40 else 0 end, null, '육류', true
  from measured_attempt cross join generate_series(0, 1) copy
 where copy = 0 or attempt_id <= 2019963;
create unlogged table measured_latest as
select attempt_id, case when attempt_id <= 2019963 then 3000000 else 0 end + attempt_id as revision_id, sido_id, sigungu_id, organization_id, winner_id, draw, opened_at
  from measured_attempt;
insert into core.auction_organization (auction_revision_id, organization_id, role) select revision_id, organization_id, 'purchaser' from measured_latest;
insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
select revision_id, code_value_id, role from measured_latest
 cross join lateral (values (sido_id::bigint, 'location_sido'), (sigungu_id::bigint, 'location_sigungu'), (1301, 'award_method'), (1402, 'item'), (400 + sido_id, 'eligibility_area')) link(code_value_id, role)
 order by revision_id;

-- 등록 사업장 10곳(업체 1~10)은 시도 셋에만 넣었다. 지난 투찰의 지역이 곧 그 사업장의 지역이라, 전국에 흩으면 `내 지역`이 전국이 된다(운영은 30일에 2,518회차).
-- 업체마다 전 기간 8,700건, 1년 700건으로 운영에서 가장 많이 넣은 등록 업체(8,628건, 911건)와 비슷하다. 최근 30일은 공고마다 20곳이 더 있다.
insert into core.bid_submission (auction_revision_id, auction_attempt_id, opened_at, roster_ordinal, source_supplier_account_id, supplier_party_id, submitted_at,
  amount, effective_amount, currency, bid_rate, rank, source_status_code_value_id, observed_roster_size, observation_id, supplier_label)
select revision_id, attempt_id, opened_at, ordinal, party, party, opened_at - interval '20 hours', (1000000 + ordinal * 1000)::numeric(18, 2), null, 'KRW',
       (89.5 + random() * 2)::numeric(15, 3), ordinal + 1, 1326, 40, revision_id, '합성 업체 ' || party
  from (
    select l.*, 100 + firm as ordinal, firm as party from measured_latest l cross join generate_series(1, 10) firm
     where l.attempt_id <= 2019963 and l.draw < 0.88 and l.sido_id <= 3 and (l.attempt_id * 31 + firm * 17) % 37 = 0
    union all
    select l.*, g, 1000 + (l.attempt_id * 37 + g * 101) % 9000 from measured_latest l cross join generate_series(1, 20) g
     where l.attempt_id between 2006500 and 2019963 and l.draw < 0.88
  ) entry;
insert into core.award_decision (auction_revision_id, auction_attempt_id, awarded_roster_ordinal, source_supplier_account_id, supplier_party_id, awarded_at,
  awarded_amount, currency, awarded_rate, runner_up_rate, source_status_code_value_id, observation_id)
select revision_id, attempt_id, 0, winner_id, winner_id, opened_at, 9000000, 'KRW', 90.1, 90.2, 1326, revision_id
  from measured_latest where attempt_id <= 2019963 and draw < 0.88;

insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at, fill_started_at, computed_at,
  activated_at, superseded_at, row_count) overriding system value values
  (9001, 'org_round_summary', md5('a')::uuid, 'v1', repeat('a', 40), 'eat:auction-location-sigungu', 'active', '2026-12-13 20:40+09', '2026-12-13 20:40+09', '2026-12-13 20:40+09',
   '2026-12-13 20:55+09', '2026-12-13 20:55+09', null, 2040000),
  (9002, 'org_round_summary', md5('b')::uuid, 'v1', repeat('a', 40), 'eat:auction-location-sigungu', 'superseded', '2026-12-13 16:40+09', '2026-12-13 16:40+09', '2026-12-13 16:40+09',
   '2026-12-13 16:55+09', '2026-12-13 16:55+09', '2026-12-13 20:55+09', 2040000),
  (9201, 'open_auction_snapshot', md5('c')::uuid, 'v1', repeat('c', 40), 'eat:auction-location-sigungu', 'active', '2026-12-14 14:50+09', '2026-12-14 14:50+09', '2026-12-14 14:50+09',
   '2026-12-14 14:52+09', '2026-12-14 14:52+09', null, 20037);
insert into mart.org_round_summary (build_id, auction_attempt_id, auction_revision_id, organization_id, item_label, announced_at, opened_at, floor_rate,
  award_method_code_value_id, base_amount, planned_amount, currency, awarded_assessment_rate, runner_up_assessment_rate, day_floor_amount, day_floor_bid_rate,
  awarded_bid_rate, list_count, below_day_floor_count, withdrawn_count, winner_supplier_party_id, lineage_status, opened_month_kst, region_sido_code_value_id,
  region_sigungu_code_value_id, result_visible_at)
select build.id, l.attempt_id, l.revision_id, l.organization_id, '육류', r.announced_at, r.opened_at, r.floor_rate, 1301, r.base_amount, r.planned_amount, 'KRW',
       case when awarded then 90.1 end, case when awarded then 90.2 end, case when awarded then r.planned_amount * 0.9 end, case when awarded then 89.82 end,
       case when awarded then 89.9198 end, nullif(r.roster_submission_count, 0), case when awarded then 2 end, case when awarded then 0 end, case when awarded then l.winner_id end,
       'observed', date_trunc('month', r.opened_at at time zone 'Asia/Seoul')::date, l.sido_id, l.sigungu_id,
       case when awarded and l.opened_at > timestamptz '2026-10-14 00:00+09' then l.opened_at + interval '3 hours' end
  from (values (9002), (9001)) build(id)
 cross join measured_latest l
  join core.auction_revision r on r.auction_revision_id = l.revision_id
 cross join lateral (select l.attempt_id <= 2019963 and l.draw < 0.88 as awarded) outcome
 order by build.id, l.sigungu_id, r.opened_at;
insert into mart.org_round_summary_item (build_id, auction_attempt_id, item_code_value_id)
select 9001, attempt_id, 1402 from measured_latest where attempt_id > 1860000;
insert into mart.open_auction_snapshot (build_id, auction_attempt_id, observed_at, observation_id, organization_id, bid_count, closes_at, opens_at, announced_at,
  base_amount, currency, item_label, floor_rate, region_sido_code_value_id, region_sigungu_code_value_id, organization_label, terms_revision_id, title, display_bid_no, first_visible_at)
select 9201, l.attempt_id, '2026-12-14 14:50+09', r.observation_id, l.organization_id, 3, r.deadline_at, r.opened_at, r.announced_at, r.base_amount, 'KRW', '육류', r.floor_rate,
       l.sido_id, l.sigungu_id, '합성 기관 ' || l.organization_id, r.auction_revision_id, r.title, r.display_bid_no,
       case when l.attempt_id % 8 = 0 then timestamptz '2026-12-14 08:00+09' + (l.attempt_id % 360) * interval '1 minute' else timestamptz '2026-12-10 09:00+09' end
  from measured_latest l join core.auction_revision r on r.auction_revision_id = l.revision_id where l.attempt_id > 2019963;

-- 발행 3만 개가 build 앞에 끝났다. 10분마다 하나씩이고 개정본을 고르게 나눠 실었다.
insert into ingest.run (run_id, mode, status, build_sha, parser_version, workflow_name, started_at, ended_at, expected_count, captured_count, published_count, excluded_count)
select md5('run' || g)::uuid, (array['poll-results', 'poll-open', 'backfill'])[1 + g % 3], 'published', repeat('a', 40), 'eat-v1', 'past-' || g,
       timestamptz '2026-12-13 20:20+09' - g * interval '10 minutes', timestamptz '2026-12-13 20:25+09' - g * interval '10 minutes', 136, 136, 136, 0
  from generate_series(1, 30000) g;
insert into ingest.publication (publication_id, run_id, status, validated_at, activated_at, expected_count, normalized_count, published_count, canonical_fingerprint,
  projector_version, projected_member_count, projection_progressed_at)
select md5('publication' || g)::uuid, md5('run' || g)::uuid, 'published', timestamptz '2026-12-13 20:24+09' - g * interval '10 minutes',
       timestamptz '2026-12-13 20:25+09' - g * interval '10 minutes', 136, 136, 136, repeat('c', 64), 'projector-1', 136, timestamptz '2026-12-13 20:25+09' - g * interval '10 minutes'
  from generate_series(1, 30000) g;
insert into ingest.publication_record (publication_id, normalized_record_id)
select md5('publication' || (1 + auction_revision_id % 30000))::uuid, auction_revision_id from core.auction_revision order by 1, 2;

drop table measured_latest;
set session_replication_role = origin;
