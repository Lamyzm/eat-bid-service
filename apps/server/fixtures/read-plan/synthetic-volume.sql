-- 읽기 계획 검사(#375)의 축소 합성 자료다. 운영의 약 1/100 크기로 사실 표를 채우고, 기준정보(기관·업체·코드값)는 운영과 같은
-- 개수로 둔다. 숫자 모양(회차당 개정본 1.85, 개정본당 명단 30줄, 하한율·상태 분포, 연도별 투찰 비율)은 2026-12-09 운영 통계를
-- 본떴다. 행 수와 열마다 서로 다른 값 수는 이 자료가 아니라 `production-statistics.json` 주입이 운영 값으로 맞춘다.
--
-- 외래 키·트리거는 끈다(session_replication_role = replica). ingest에서 API가 읽는 표(회차 `run`, 발행 `publication`·`publication_record`)만
-- 채우고, 관측 번호와 정규화 기록 번호는 개정본 번호를 그대로 쓴다. CHECK 제약은 켜져 있으므로 값은 제약을 지킨다.
set session_replication_role = replica;
select setseed(0.375);

-- autovacuum은 채우기 전에 표마다 끈다(#1199). 이 파일은 트랜잭션 하나로 돌아 커밋 순간 큰 표가 한꺼번에 생기고, 그때 autovacuum이
-- 끼면 VACUUM이 visibility map을 채운 표만 index-only scan이 싸진다. 끼는지는 시점에 달려 같은 코드에서 계획이 달라진다. 통계는
-- `applyStatistics`의 ANALYZE 한 번이 만든다.
do $$
declare target regclass;
begin
  for target in select c.oid::regclass from pg_class c join pg_namespace n on n.oid = c.relnamespace
                 where c.relkind = 'r' and n.nspname in ('ingest', 'core', 'mart', 'app') loop
    execute format('alter table %s set (autovacuum_enabled = false)', target);
  end loop;
end $$;

-- 코드 체계: 운영과 같은 번호·이름공간이다. reader는 이름공간 문자열로 체계를 찾는다.
insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy) overriding system value values
  (1, 'eat:auction-location-sido', 'aT', 'source-managed', 'effective-dated'),
  (2, 'eat:auction-location-sigungu', 'aT', 'source-managed', 'effective-dated'),
  (3, 'eat:eligibility-area', 'aT', 'source-managed', 'effective-dated'),
  (4, 'mois:administrative-region', 'Ministry of the Interior and Safety', 'source-managed', 'effective-dated'),
  (6, 'eat:organization', 'aT', 'source-managed', 'effective-dated'),
  (7, 'eat:supplier-account', 'aT', 'source-managed', 'effective-dated'),
  (85, 'eat:bid-status', 'aT', 'source-managed', 'effective-dated'),
  (86, 'eat:withdrawal-flag', 'aT', 'source-managed', 'effective-dated'),
  (87, 'eat:business-number', 'aT', 'source-managed', 'effective-dated'),
  (88, 'eat:planned-price-type', 'aT', 'source-managed', 'effective-dated'),
  (89, 'eat:award-method', 'aT', 'source-managed', 'effective-dated'),
  (91, 'eat:attempt-status', 'aT', 'source-managed', 'effective-dated'),
  (756, 'eatbid:auction-item', 'eatbid', 'product-managed', 'effective-dated'),
  (788, 'eat:solo-bid-method', 'aT', 'source-managed', 'effective-dated'),
  (840, 'eat:announcement-change-kind', 'aT', 'source-managed', 'effective-dated'),
  (1417, 'eat:main-item-restriction', 'aT', 'source-managed', 'effective-dated'),
  (1418, 'eat:certification-kind', 'aT', 'source-managed', 'effective-dated'),
  (1451, 'eat:reserve-price-selection-flag', 'aT', 'source-managed', 'effective-dated');

-- 코드값 번호 대역: 시도 1~19, 시군구 101~335, 참가제한지역 401~650, 행정구역 701~1237, 낙찰 방식 1301~1315,
-- 작은 체계 1320~1460, 기관 10001~19625, 업체 계정 30001~41551, 사업자번호 50001~61365.
insert into core.code_value (code_value_id, code_scheme_id, code, valid_from, active) overriding system value
select id, scheme, code, timestamptz '2015-01-01 00:00+09', true from (
  select g as id, 1 as scheme, (g - 1)::text as code from generate_series(1, 19) g
  union all select 100 + g, 2, lpad((g * 7)::text, 5, '0') from generate_series(1, 235) g
  union all select 400 + g, 3, lpad(((g % 19) + 1)::text, 2, '0') || case when g <= 19 then '000' else lpad(g::text, 3, '0') end from generate_series(1, 250) g
  union all select 700 + g, 4, lpad((g * 11)::text, 10, '0') from generate_series(1, 537) g
  union all select 1300 + g, 89, code from unnest(array['001','003','005','006','007','008','009','010','013','014','015','016','017','018','019']) with ordinality as t(code, g)
  union all select 1320 + g, 88, code from unnest(array['001','002','999']) with ordinality as t(code, g)
  union all select 1325 + g, 85, code from unnest(array['001','002','005']) with ordinality as t(code, g)
  union all select 1330 + g, 86, code from unnest(array['N','Y']) with ordinality as t(code, g)
  union all select 1335 + g, 91, code from unnest(array['001','003','004','005','006','007','008','009','011','012','013','999']) with ordinality as t(code, g)
  union all select 1400 + g, 756, code from unnest(array['가공식품','육류','농산물','수산물','가금류','김치류','곡류','우유류']) with ordinality as t(code, g)
  union all select 1410 + g, 788, code from unnest(array['001','002']) with ordinality as t(code, g)
  union all select 1420 + g, 840, code from unnest(array['000','001','003']) with ordinality as t(code, g)
  union all select 1430 + g, 1417, code from unnest(array['N','Y']) with ordinality as t(code, g)
  union all select 1440 + g, 1418, code from unnest(array['041','042','043','045','046','048','999']) with ordinality as t(code, g)
  union all select 1450 + g, 1451, code from unnest(array['N','Y']) with ordinality as t(code, g)
  union all select 10000 + g, 6, 'B' || lpad(g::text, 9, '0') from generate_series(1, 9625) g
  union all select 30000 + g, 7, 'S' || lpad(g::text, 9, '0') from generate_series(1, 11551) g
  union all select 50000 + g, 87, (1000000000 + g * 37)::text from generate_series(1, 11365) g
) codes;

-- 이름은 관측 라벨에만 있다(운영처럼 canonical_name은 비어 있다). 기관·지역 라벨은 여러 번 관측된다.
insert into core.code_label_observation (code_label_observation_id, code_value_id, label, language, observed_at, observation_id) overriding system value
select row_number() over (), v.code_value_id,
       case v.code_scheme_id when 6 then '합성 기관 ' || v.code when 1 then '시도 ' || v.code when 2 then '시군구 ' || v.code
         when 3 then '지역 ' || v.code else '라벨 ' || v.code end || case when copy > 1 then ' (' || copy || ')' else '' end,
       'und', timestamptz '2015-01-01 00:00+09' + (copy * interval '200 days'), v.code_value_id * 10 + copy
  from core.code_value v
  cross join lateral generate_series(1, case when v.code_scheme_id in (1, 2, 3) then 20 when v.code_scheme_id = 6 then 9 else 1 end) copy
 where v.code_scheme_id <> 87;

-- 시군구의 부모 시도는 코드 release 구성원이 말한다(대상 지역 목록이 이것을 읽는다).
insert into core.code_release (code_release_id, source_release_id, code_scheme_id, source_version, published_at, promoted_grain, source_row_count, member_count, excluded_row_count) overriding system value values
  (1, '00000000-0000-4000-8000-000000000375', 2, '2026-12', timestamptz '2026-12-01 00:00+09', array['sido', 'sigungu'], 254, 254, 0);
insert into core.code_release_member (code_release_id, code_value_id, parent_code_value_id, grain, active, valid_from)
select 1, g, null, 'sido', true, timestamptz '2015-01-01 00:00+09' from generate_series(1, 19) g
union all select 1, 100 + g, (g % 19) + 1, 'sigungu', true, timestamptz '2015-01-01 00:00+09' from generate_series(1, 235) g;
insert into core.code_mapping (code_mapping_id, from_code_value_id, to_code_value_id, relation, valid_from, evidence_observation_id, status) overriding system value
select g, 100 + g, (g % 19) + 1, 'parent', timestamptz '2015-01-01 00:00+09', 1, 'observed' from generate_series(1, 235) g;

insert into core.organization (organization_id, type, canonical_name) overriding system value
select g, 'unknown', null from generate_series(1, 9625) g;
insert into core.organization_identifier (organization_identifier_id, organization_id, code_value_id, observation_id) overriding system value
select g, g, 10000 + g, g from generate_series(1, 9625) g;
insert into core.supplier_party (supplier_party_id, type, canonical_name, business_number_code_value_id) overriding system value
select g, 'unknown', null, 50000 + g from generate_series(1, 11365) g;
insert into core.source_supplier_account (source_supplier_account_id, supplier_party_id, source_system, account_code_value_id, observation_id) overriding system value
select g, ((g - 1) % 11365) + 1, 'eat', 30000 + g, g from generate_series(1, 11551) g;

-- 회차: 연도 비율은 운영 투찰 분할 크기(2015 1.5% … 2026 29%)를 따른다. 기관은 업무량이 고르지 않아 1.35제곱으로 치우친다
-- (가장 바쁜 기관이 회차의 약 0.1% — 운영 MCV 0.09%). 회차 번호는 개찰 시각 순이다 — 운영도 수집 순서라 번호와 시각의 상관이 0.9를
-- 넘고, 그 상관이 색인 훑기 비용을 바꾼다.
create temporary table synthetic_attempt as
with drawn as (
  select random() as year_draw, random() as day_draw, random() as org_draw, random() as region_draw
    from generate_series(1, 19700) g
), year_weight(year, upto) as (
  values (2015, 0.014), (2016, 0.063), (2017, 0.112), (2018, 0.156), (2019, 0.214), (2020, 0.260),
         (2021, 0.326), (2022, 0.389), (2023, 0.455), (2024, 0.526), (2025, 0.600), (2026, 1.0)
), placed as (
  select (select min(year) from year_weight where d.year_draw <= upto) as year, d.day_draw,
         1 + floor(9625 * power(d.org_draw, 1.35))::int as organization_id,
         101 + floor(235 * d.region_draw)::int as sigungu_id
    from drawn d
), timed as (
  select make_timestamptz(year, 1, 1, 11, 0, 0, 'Asia/Seoul')
           + floor(day_draw * case when year = 2026 then 339 else 364 end) * interval '1 day' as opened_at,
         organization_id, sigungu_id
    from placed
)
select row_number() over (order by opened_at, organization_id, sigungu_id) as attempt_id, opened_at, organization_id, sigungu_id from timed;

insert into core.auction_attempt (auction_attempt_id, source_system, external_bid_id) overriding system value
select attempt_id, 'eat', 'E' || lpad(attempt_id::text, 9, '0') from synthetic_attempt;

-- 개정본: 회차당 1~2개(평균 1.85). 관측 번호는 개정본 번호와 같게 둬 최신 개정본 규칙(관측 번호 desc)이 마지막 개정본을 고른다.
create temporary table synthetic_revision as
select row_number() over (order by a.attempt_id, copy) as revision_id, a.attempt_id, copy,
       count(*) over (partition by a.attempt_id) = copy as latest,
       a.opened_at, a.organization_id, a.sigungu_id, random() as draw
  from synthetic_attempt a
  cross join lateral generate_series(1, case when random() < 0.85 then 2 else 1 end) copy;

insert into core.auction_revision (
  auction_revision_id, auction_attempt_id, normalized_record_id, observation_id, content_sha256, display_bid_no, source_status, title,
  announced_at, deadline_at, opened_at, base_amount, planned_amount, floor_rate, currency, roster_submission_count, source_roster_size,
  source_category_label, lineage_observed
) overriding system value
select r.revision_id, r.attempt_id, r.revision_id, r.revision_id, md5(r.revision_id::text) || md5(r.attempt_id::text),
       'D' || lpad(r.attempt_id::text, 9, '0'),
       case when r.draw < 0.624 then '낙찰' when r.draw < 0.842 then '진행중' when r.draw < 0.905 then '유찰' when r.draw < 0.953 then '공고취소' else '입찰마감' end,
       '합성 공고 ' || r.attempt_id,
       r.opened_at - interval '7 days', r.opened_at - interval '1 hour', r.opened_at,
       (1000000 + floor(r.draw * 90000000))::numeric(18, 2),
       case when r.draw < 0.69 then (1000000 + floor(r.draw * 90000000) * 1.01)::numeric(18, 2) end,
       case when r.draw < 0.717 then 90.000 when r.draw < 0.970 then 88.000 when r.draw < 0.983 then 87.745 when r.draw < 0.993 then 84.245 else 82.995 end,
       'KRW', 10 + floor(r.draw * 41)::int, 10 + floor(r.draw * 41)::int, case when r.draw < 0.5 then '육류' end, true
  from synthetic_revision r;

insert into core.auction_organization (auction_revision_id, organization_id, role)
select revision_id, organization_id, 'purchaser' from synthetic_revision;

-- 공고 관측마다 구매기관 코드 라벨이 함께 관측된다. 명단·내 투찰 조회는 이 라벨의 관측 시각을 명단 관측 시각의 근거로 읽는다.
insert into core.code_label_observation (code_label_observation_id, code_value_id, label, language, observed_at, observation_id) overriding system value
select 1000000 + r.revision_id, identifier.code_value_id, '합성 기관 ' || r.organization_id, 'und', r.opened_at + interval '3 hours', r.revision_id
  from synthetic_revision r
  join core.organization_identifier identifier on identifier.organization_id = r.organization_id;

-- 공고 코드 다리: 개정본마다 시도·시군구·낙찰 방식·예정가격 방식 하나, 참가제한지역 1~2개, 단독입찰·변경 구분 대부분, 품목 0~3개.
insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
select revision_id, code_value_id, role from (
  select r.revision_id, ((r.sigungu_id - 101) % 19) + 1 as code_value_id, 'location_sido' as role from synthetic_revision r
  union all select r.revision_id, r.sigungu_id, 'location_sigungu' from synthetic_revision r
  union all select r.revision_id, 401 + ((r.sigungu_id - 101) % 19), 'eligibility_area' from synthetic_revision r
  union all select r.revision_id, 420 + ((r.sigungu_id * 7) % 231), 'eligibility_area' from synthetic_revision r where r.draw < 0.56
  union all select r.revision_id, case when r.draw < 0.3 then 1302 else 1301 + floor(r.draw * 15)::int end, 'award_method' from synthetic_revision r
  union all select r.revision_id, 1321 + floor(r.draw * 3)::int, 'planned_price_method' from synthetic_revision r
  union all select r.revision_id, 1411 + floor(r.draw * 2)::int, 'solo_bid_method' from synthetic_revision r where r.draw < 0.92
  union all select r.revision_id, 1421 + floor(r.draw * 3)::int, 'announcement_change_kind' from synthetic_revision r where r.draw < 0.90
  union all select r.revision_id, 1431 + floor(r.draw * 2)::int, 'main_item_restriction' from synthetic_revision r where r.draw < 0.17
  union all select r.revision_id, 1441 + floor(r.draw * 7)::int, 'certification_kind' from synthetic_revision r where r.draw < 0.07
  union all select r.revision_id, 1401 + ((r.revision_id + atom) % 8)::int, 'item' from synthetic_revision r
    cross join generate_series(0, 2) atom where r.draw < 0.66 and atom <= floor(r.draw * 4)
) links;

-- 명단: 개정본마다 10~50줄(평균 30). 업체는 1.35제곱으로 치우쳐 가장 바쁜 업체가 줄의 약 0.1%다(운영 MCV 0.11%).
insert into core.bid_submission (
  bid_submission_id, auction_revision_id, auction_attempt_id, opened_at, roster_ordinal, source_supplier_account_id, supplier_party_id,
  submitted_at, amount, effective_amount, currency, bid_rate, rank, source_status_code_value_id, withdrawal_code_value_id,
  observed_roster_size, observation_id, supplier_label
) overriding system value
select row_number() over (), r.revision_id, r.attempt_id, r.opened_at, ordinal, party, party,
       r.opened_at - interval '20 hours', (1000000 + ordinal * 1000)::numeric(18, 2), null, 'KRW',
       (86 + random() * 4)::numeric(15, 3), ordinal, 1326, 1331, 10 + floor(r.draw * 41)::int, r.revision_id, '합성 업체 ' || party
  -- 업체는 줄마다 뽑는다. 바깥 행을 참조하지 않는 lateral 부분질의는 한 번만 계산돼 모든 줄이 한 업체가 된다.
  from (select r.*, ordinal, 1 + floor(11365 * power(random(), 1.35))::int as party
          from synthetic_revision r
          cross join lateral generate_series(1, 10 + floor(r.draw * 41)::int) ordinal) r;

-- 낙찰: 낙찰 상태 개정본의 명단 첫 줄이다.
insert into core.award_decision (
  award_decision_id, auction_revision_id, auction_attempt_id, awarded_roster_ordinal, source_supplier_account_id, supplier_party_id,
  awarded_at, awarded_amount, currency, awarded_rate, runner_up_rate, source_status_code_value_id, observation_id
) overriding system value
select row_number() over (), b.auction_revision_id, b.auction_attempt_id, b.roster_ordinal, b.source_supplier_account_id, b.supplier_party_id,
       b.opened_at, b.amount, 'KRW', b.bid_rate, b.bid_rate + 0.1, 1326, b.observation_id
  from core.bid_submission b
  join core.auction_revision r on r.auction_revision_id = b.auction_revision_id
 where b.roster_ordinal = 1 and r.source_status = '낙찰';

-- 예비가격 후보: 최신 개정본마다 15개 묶음 한 줄이다. 앞의 넷이 뽑힌 것으로 둔다.
insert into core.reserve_price_draw (
  auction_revision_id, auction_attempt_id, candidate_sequences, candidate_ratios, candidate_amounts, currency, selection_code_value_ids, observation_id
)
select r.revision_id, r.attempt_id, draw.sequences, draw.ratios, draw.amounts, 'KRW', draw.selections, r.revision_id
  from synthetic_revision r
  cross join lateral (
    select array_agg(g::text order by g) as sequences, array_agg((0.97 + g * 0.004)::numeric(7, 6) order by g) as ratios,
           array_agg((1000000 + r.revision_id * 100 + g * 4000)::numeric(18, 2) order by g) as amounts,
           array_agg(case when g <= 4 then 1452 else 1451 end::bigint order by g) as selections
      from generate_series(1, 15) g
  ) draw
 where r.latest;

insert into core.auction_attempt_link (
  auction_attempt_link_id, auction_revision_id, from_auction_attempt_id, to_auction_attempt_id, relation, display_bid_no, observation_id
) overriding system value
select row_number() over (), r.revision_id, r.attempt_id, greatest(r.attempt_id - 1, 1), case when r.draw < 0.68 then 'chain_member' else 'parent' end,
       'D' || lpad(r.attempt_id::text, 9, '0'), r.revision_id
  from synthetic_revision r where r.latest and r.attempt_id % 4 = 0;

-- mart 빌드: 운영처럼 활성 build 하나가 요약 행을 모두 갖고, 지난 build는 원장에만 남는다.
insert into mart.build (
  build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at, computed_at,
  activated_at, superseded_at, row_count
) overriding system value
select 9000 + g, 'org_round_summary', md5('org_round_summary' || g)::uuid, 'v1', repeat('a', 40), 'eat:auction-location-sigungu',
       case when g = 1 then 'active' else 'superseded' end, timestamptz '2026-12-06 00:00+09' - g * interval '1 hour',
       timestamptz '2026-12-06 00:00+09' - g * interval '1 hour', timestamptz '2026-12-06 00:00+09' - g * interval '1 hour',
       timestamptz '2026-12-06 00:00+09' - g * interval '1 hour' + interval '1 minute',
       case when g > 1 then timestamptz '2026-12-06 00:00+09' - (g - 1) * interval '1 hour' + interval '1 minute' end, 19700
  from generate_series(1, 30) g
union all
select 9100 + g, 'win_rate_distribution_monthly', md5('win_rate_distribution_monthly' || g)::uuid, 'v1', repeat('b', 40), 'eat:auction-location-sigungu',
       case when g = 1 then 'active' else 'superseded' end, timestamptz '2026-12-06 00:00+09' - g * interval '1 hour',
       timestamptz '2026-12-06 00:00+09' - g * interval '1 hour', timestamptz '2026-12-06 00:00+09' - g * interval '1 hour',
       timestamptz '2026-12-06 00:00+09' - g * interval '1 hour' + interval '1 minute',
       case when g > 1 then timestamptz '2026-12-06 00:00+09' - (g - 1) * interval '1 hour' + interval '1 minute' end, 33000
  from generate_series(1, 30) g
union all
select 9200 + g, 'open_auction_snapshot', md5('open_auction_snapshot' || g)::uuid, 'v1', repeat('c', 40), 'eat:auction-location-sigungu',
       case when g = 1 then 'active' else 'superseded' end, timestamptz '2026-12-06 00:00+09' - g * interval '10 minutes',
       timestamptz '2026-12-06 00:00+09' - g * interval '10 minutes', timestamptz '2026-12-06 00:00+09' - g * interval '10 minutes',
       timestamptz '2026-12-06 00:00+09' - g * interval '10 minutes' + interval '1 minute',
       case when g > 1 then timestamptz '2026-12-06 00:00+09' - (g - 1) * interval '10 minutes' + interval '1 minute' end, 30
  from generate_series(1, 30) g;

insert into mart.org_round_summary (
  build_id, auction_attempt_id, auction_revision_id, organization_id, item_label, announced_at, opened_at, floor_rate,
  award_method_code_value_id, base_amount, planned_amount, currency, awarded_assessment_rate, runner_up_assessment_rate,
  day_floor_amount, day_floor_bid_rate, awarded_bid_rate, list_count, below_day_floor_count, withdrawn_count, winner_supplier_party_id,
  lineage_status, opened_month_kst, quarantine_reason, region_sido_code_value_id, region_sigungu_code_value_id
)
select 9001, r.auction_attempt_id, r.auction_revision_id, o.organization_id, r.source_category_label, r.announced_at, r.opened_at, r.floor_rate,
       method.code_value_id, r.base_amount, r.planned_amount, 'KRW', 99.5 + random(), 99.6 + random(),
       case when r.planned_amount is not null then r.planned_amount * 0.9 end, case when r.planned_amount is not null then 89.5 end,
       award.awarded_rate, r.roster_submission_count, 2, 0, award.supplier_party_id,
       'observed', date_trunc('month', r.opened_at at time zone 'Asia/Seoul')::date,
       case when r.auction_revision_id % 7000 = 0 then 'opening-gap-over-45-days' end,
       sido.code_value_id, sigungu.code_value_id
  from core.auction_revision r
  join synthetic_revision s on s.revision_id = r.auction_revision_id and s.latest
  join core.auction_organization o on o.auction_revision_id = r.auction_revision_id
  join core.auction_revision_code_value method on method.auction_revision_id = r.auction_revision_id and method.role = 'award_method'
  join core.auction_revision_code_value sido on sido.auction_revision_id = r.auction_revision_id and sido.role = 'location_sido'
  join core.auction_revision_code_value sigungu on sigungu.auction_revision_id = r.auction_revision_id and sigungu.role = 'location_sigungu'
  left join core.award_decision award on award.auction_revision_id = r.auction_revision_id
 -- 운영 요약 표는 시군구 순으로 채워져 그 열의 물리 상관이 1에 가깝다.
 order by sigungu.code_value_id, r.opened_at;

-- 회차 요약과 열린 공고 build는 글을 읽은 build다(ADR 0138 결정 11).
insert into mart.build_item_words (build_id, words_version)
select build_id, 'item-words-1' from mart.build where mart_name in ('org_round_summary', 'open_auction_snapshot');

insert into mart.org_round_summary_item (build_id, auction_attempt_id, item_code_value_id)
select distinct 9001, r.auction_attempt_id, item.code_value_id
  from core.auction_revision r
  join synthetic_revision s on s.revision_id = r.auction_revision_id and s.latest
  join core.auction_revision_code_value item on item.auction_revision_id = r.auction_revision_id and item.role = 'item';

-- 품목 칸이 빈 회차에서 읽어 낸 품목이다(ADR 0138). 한두 개씩 읽는다(실측 평균 1.35개).
insert into mart.org_round_summary_item_reading (build_id, auction_attempt_id, item_code_value_id, source, certainty, word)
select summary.build_id, summary.auction_attempt_id, 1401 + ((summary.auction_attempt_id + atom) % 8)::int, 'title', 'named', '합성 낱말'
  from mart.org_round_summary summary
  cross join generate_series(0, 1) atom
 where (atom = 0 or summary.auction_attempt_id % 3 = 0)
   and not exists (select 1 from mart.org_round_summary_item item
                    where item.build_id = summary.build_id and item.auction_attempt_id = summary.auction_attempt_id);

-- 분포 mart: 범위(전국·시도·시군구·기관) × 달 × 하한율 × 칸. 운영 범위 비율(기관 50%, 시군구 29%, 시도 15%, 전국 6%)을 따른다.
insert into mart.win_rate_distribution_monthly (
  build_id, win_rate_distribution_id, scope, region_code_value_id, organization_id, floor_rate, award_method_code_value_id,
  month_kst, bin_lower, bin_width, attempt_count
) overriding system value
select 9101, row_number() over (), scope, region, organization, floor_rate, 1302, month, 99 + bin * 0.1, 0.1, 1 + floor(random() * 9)::int
  from (
    select case when d < 0.5 then 'organization' when d < 0.794 then 'district' when d < 0.942 then 'province' else 'national' end as scope, d, g
      from (select random() as d, g from generate_series(1, 33000) g) drawn
  ) scoped
  cross join lateral (select
    case scope when 'district' then 101 + g % 235 when 'province' then 1 + g % 19 end as region,
    case scope when 'organization' then 1 + g % 9625 end as organization,
    case when g % 10 < 7 then 90.000 else 88.000 end as floor_rate,
    (date '2015-01-01' + (g % 143) * interval '1 month')::date as month,
    g % 20 as bin) axis
on conflict do nothing;

-- 열린 공고 사진: 활성 build는 지금 열린 회차, 지난 build는 같은 회차의 옛 사진이다.
insert into mart.open_auction_snapshot (
  build_id, open_auction_snapshot_id, auction_attempt_id, observed_at, observation_id, organization_id, bid_count, closes_at, opens_at,
  announced_at, base_amount, currency, item_label, floor_rate, region_sido_code_value_id, region_sigungu_code_value_id, organization_label,
  terms_revision_id, title, display_bid_no
) overriding system value
select 9200 + snap, row_number() over (), r.auction_attempt_id, timestamptz '2026-12-06 00:00+09' - snap * interval '10 minutes', r.auction_revision_id,
       o.organization_id, 3, r.deadline_at, r.opened_at, r.announced_at, r.base_amount, 'KRW', r.source_category_label, r.floor_rate,
       sido.code_value_id, sigungu.code_value_id, '합성 기관 ' || o.organization_id, r.auction_revision_id, r.title, r.display_bid_no
  from core.auction_revision r
  join synthetic_revision s on s.revision_id = r.auction_revision_id and s.latest
  join core.auction_organization o on o.auction_revision_id = r.auction_revision_id
  join core.auction_revision_code_value sido on sido.auction_revision_id = r.auction_revision_id and sido.role = 'location_sido'
  join core.auction_revision_code_value sigungu on sigungu.auction_revision_id = r.auction_revision_id and sigungu.role = 'location_sigungu'
  cross join generate_series(1, 20) snap
 where r.opened_at >= timestamptz '2026-11-29 00:00+09';
insert into mart.open_auction_snapshot_item (open_auction_snapshot_id, item_code_value_id)
select snapshot.open_auction_snapshot_id, 1401 + (snapshot.open_auction_snapshot_id % 8)::int from mart.open_auction_snapshot snapshot;
-- 품목 글이 없는 줄에서 읽어 낸 품목이다(ADR 0138). 위 품목과 겹치지 않는 다음 코드를 쓴다.
insert into mart.open_auction_snapshot_item_reading (open_auction_snapshot_id, item_code_value_id, source, certainty, word)
select snapshot.open_auction_snapshot_id, 1401 + ((snapshot.open_auction_snapshot_id + 1) % 8)::int, 'title', 'named', '합성 낱말'
  from mart.open_auction_snapshot snapshot where snapshot.item_label is null;

insert into mart.build_coverage (build_id, region_code_value_id, month_kst, expected_count, observed_count, normalized_count, quarantined_count, coverage)
select 9001, null, (date '2015-01-01' + g * interval '1 month')::date, 100, 100, 100, 0, 'complete' from generate_series(0, 142) g;
insert into mart.build_exclusion_month (build_id, month_kst, excluded_auction_count, unresolved_auction_count)
select 9001, (date '2015-01-01' + g * interval '1 month')::date, 1, 0 from generate_series(0, 142, 4) g;

-- 발행 원장: 회차 요약 build(9001)가 core를 읽기 전에 끝난 발행이 개정본 대부분을 실었고, 그 뒤 정기 수집 4회가 마지막 800개를 실었다.
-- 회차 요약을 읽는 조회는 이 800개의 공고를 core에서 바로 읽는다(ADR 0140). 저녁 build와 아침 build 사이에 쌓이는 크기다.
-- 발행 수는 운영 크기(약 5,000회)를 줄이지 않고 그대로 둔다. planner는 발행 하나의 구성원을 `구성원 행 수 / 발행 수`로 셈하므로, 수를 줄이면 운영 행 수를
-- 주입했을 때 발행 하나가 수만 건을 실은 것으로 보인다. 관제 응답이 run ID를 UUID로 검사하므로 md5에 버전 자리를 맞춰 넣는다.
create temporary table synthetic_publication as
select g, overlay(overlay(md5('run' || g) placing '4' from 13) placing 'a' from 17)::uuid as run_id, md5('publication' || g)::uuid as publication_id,
       case when g > 4996 then timestamptz '2026-12-05 23:10+09' + (g - 4996) * interval '10 minutes'
            else timestamptz '2026-12-05 22:00+09' - g * interval '20 minutes' end as ended_at,
       case when g > 4996 then (array['poll-results', 'poll-open'])[1 + g % 2] else (array['poll-results', 'poll-open', 'backfill', 'replay'])[1 + g % 4] end as mode
  from generate_series(1, 5000) g;
create temporary table synthetic_member as
select md5('publication' || case when newest <= 800 then 4997 + revision_id % 4 else 1 + revision_id % 4996 end)::uuid as publication_id, revision_id
  from (select revision_id, row_number() over (order by revision_id desc) as newest from synthetic_revision) ordered;
insert into ingest.run (run_id, mode, status, build_sha, parser_version, workflow_name, started_at, ended_at, expected_count, captured_count, published_count, excluded_count)
select p.run_id, p.mode, 'published', repeat('a', 40), 'eat-v1', 'synthetic-' || p.g, p.ended_at - interval '5 minutes', p.ended_at, m.members, m.members, m.members, 0
  from synthetic_publication p join (select publication_id, count(*)::int as members from synthetic_member group by 1) m using (publication_id);
insert into ingest.publication (publication_id, run_id, status, validated_at, activated_at, expected_count, normalized_count, published_count,
  canonical_fingerprint, projector_version, projected_member_count, projection_progressed_at)
select p.publication_id, p.run_id, 'published', p.ended_at - interval '1 minute', p.ended_at, m.members, m.members, m.members, repeat('c', 64), 'projector-1',
       m.members, p.ended_at + interval '10 seconds'
  from synthetic_publication p join (select publication_id, count(*)::int as members from synthetic_member group by 1) m using (publication_id);
insert into ingest.publication_record (publication_id, normalized_record_id) select publication_id, revision_id from synthetic_member;
-- ANALYZE가 표 전체를 읽게 한다(300 × 목표 행). 까닭은 `plan-statistics.ts`의 `sampleWholeTables`와 같다.
alter table ingest.publication_record alter column publication_id set statistics 1000;
drop table synthetic_publication;
drop table synthetic_member;

insert into app.principal (principal_id) overriding system value select g from generate_series(1, 4) g;
insert into app.workspace (workspace_id, name) overriding system value select g, '합성 작업공간 ' || g from generate_series(1, 4) g;
insert into app.learned_pick_enablement (learned_pick_enablement_id, workspace_id, supplier_party_id, enabled_at, enabled_by_principal_id) overriding system value
values (1, 1, 1, timestamptz '2026-11-01 00:00+09', 1), (2, 2, 2, timestamptz '2026-11-01 00:00+09', 1);
insert into app.bid_display_record (
  bid_display_record_id, workspace_id, auction_attempt_id, method, method_version, floor_rate, first_base_relative_rate, basis_period,
  basis_count, first_served_at, last_served_at
) overriding system value
select g, 1 + g % 4, 19700 - g, 'market-pick', '2026-09-01', 90.000, 88.6410, '3-months', 100,
       timestamptz '2026-11-01 00:00+09' + g * interval '1 hour', timestamptz '2026-11-01 00:00+09' + g * interval '1 hour'
  from generate_series(1, 1850) g;

set session_replication_role = origin;
drop table synthetic_attempt;
drop table synthetic_revision;
