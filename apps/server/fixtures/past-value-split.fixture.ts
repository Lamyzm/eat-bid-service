/**
 * @module 책임: 지난 값 나누기 검사가 쓰는 격리 PostgreSQL의 공고 — 계정의 업체 셋이 넣은 앞 석 달 회차와 9월 공고 다섯 건 — 과 재생 성적을 지어낸 금액으로
 * 심는다(#1416).
 *
 * ingest 원본 표는 API가 읽지 않으므로 외래 키를 끄고 채우지 않는다(`opening-day.fixture.ts`와 같은 방식). CHECK 제약은 켜져 있다.
 */
import { disposableDatabase, type TestSql } from "./disposable-database.fixture";

/** 합성 사업자등록번호다. 검증번호 규칙만 만족하며 실재하는 업체의 번호가 아니다. 이 순서로 등록한다. */
export const PAST_SPLIT_BUSINESS_NUMBERS = ["9000000016", "9000000020", "9000000035"] as const;
export const PAST_SPLIT_PARTIES = [7001, 7002, 7003] as const;
export const PAST_SPLIT_NOW = "2026-09-30T05:00:00Z";
/** 모든 업체의 모든 공고에서 재생 성적이 낸 K2 칸이다. 나누지 않으면 셋이 같은 값을 받는다. */
export const PAST_SPLIT_MODEL_CELL = 9937;

const ROUND_BUILD = 810;
const SCORE_BUILD = 811;
const RELEASE = "00000000-0000-0000-0000-000000001416";
/** 재생 성적을 다시 계산한 build의 원본 릴리스다. 같은 릴리스와 판의 build는 하나뿐이다(`mart_build_idempotency_key`). */
const NEXT_RELEASE = "00000000-0000-0000-0000-000000001417";
const COMPETITORS = [7010, 7011] as const;

export interface PastSplitNotice {
  readonly auction: number;
  readonly openedAt: string;
  /** 업체마다의 투찰 시각이다. 시각을 모르면 null이고, 열쇠가 없으면 넣지 않았다. */
  readonly submitted: Readonly<Partial<Record<(typeof PAST_SPLIT_PARTIES)[number], string | null>>>;
}

/** 201 넣은 순서가 등록 순과 다름, 202 시각을 모름, 203 한 곳만 넣음, 204 배정 기록이 있음(기록은 시험이 적는다), 205 앞달에 넣고 9월에 개찰. */
export const pastSplitNotices: readonly PastSplitNotice[] = [
  { auction: 201, openedAt: "2026-09-08T02:00:00Z", submitted: { 7001: "2026-09-07T03:00:00Z", 7002: "2026-09-07T04:00:00Z", 7003: "2026-09-07T01:00:00Z" } },
  { auction: 202, openedAt: "2026-09-09T02:00:00Z", submitted: { 7001: null, 7002: null, 7003: null } },
  { auction: 203, openedAt: "2026-09-10T02:00:00Z", submitted: { 7002: "2026-09-09T03:00:00Z" } },
  { auction: 204, openedAt: "2026-09-11T02:00:00Z", submitted: { 7001: "2026-09-10T01:00:00Z", 7002: "2026-09-10T02:00:00Z" } },
  { auction: 205, openedAt: "2026-09-01T02:00:00Z", submitted: { 7001: "2026-08-31T03:00:00Z", 7002: "2026-08-31T02:00:00Z", 7003: "2026-08-31T01:00:00Z" } },
];

const identitySeed = `
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy) overriding system value values
    (3, 'eat:organization', 'aT', 'source-managed', 'effective-dated'),
    (4, 'eat:supplier-account', 'aT', 'source-managed', 'effective-dated'),
    (5, 'eat:bid-status', 'aT', 'source-managed', 'effective-dated'),
    (8, 'eat:business-number', 'aT', 'source-managed', 'effective-dated');
  insert into core.code_value (code_value_id, code_scheme_id, code) overriding system value values
    (31, 3, 'ORG-1'), (41, 4, 'ACCOUNT'), (51, 5, '002'),
    ${PAST_SPLIT_BUSINESS_NUMBERS.map((number, index) => `(${81 + index}, 8, '${number}')`).join(", ")};
  insert into core.code_label_observation (code_value_id, label, language, observed_at, observation_id) values
    (31, '가온중학교', 'und', '2026-06-01T00:00:00Z', 1);
  insert into core.organization (organization_id, type, canonical_name) overriding system value values (301, 'school', null);
  insert into core.organization_identifier (organization_id, code_value_id, observation_id) values (301, 31, 1);
  insert into core.supplier_party (supplier_party_id, type, business_number_code_value_id) overriding system value values
    ${[...PAST_SPLIT_PARTIES.map((party, index) => `(${party}, 'company', ${81 + index})`), ...COMPETITORS.map((party) => `(${party}, 'company', null)`)].join(", ")};
  insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
  values ('${RELEASE}', 'eat', 'eat-2026-09-30', 'planned', '2026-09-30T00:00:00Z');
`;

/** 기초금액 10,000,000원, 예정가격 9,900,000원, 하한율 90%라 하한은 하한 기준 배수 0.9900이다. 배수를 투찰률(소수 셋째 자리)로 옮겨 적는다. */
async function seedAuction(owner: TestSql, input: {
  readonly auction: number;
  readonly openedAt: string;
  readonly bids: readonly { readonly party: number; readonly ratio: number; readonly submittedAt: string | null }[];
}): Promise<void> {
  const { auction, openedAt } = input;
  const revision = auction + 1000;
  await owner`insert into core.auction_attempt (auction_attempt_id, source_system, external_bid_id) overriding system value
    values (${auction}, 'eat', ${`external-${auction}`})`;
  await owner`insert into core.auction_revision
      (auction_revision_id, auction_attempt_id, normalized_record_id, observation_id, content_sha256, display_bid_no, source_status, title,
       announced_at, opened_at, base_amount, planned_amount, floor_rate, currency, roster_submission_count, source_roster_size, lineage_observed)
    overriding system value
    values (${revision}, ${auction}, ${revision}, ${revision}, ${revision.toString(16).padStart(64, "0")}, ${`가상-${auction}`}, '입찰마감',
       ${`합성 공고 ${auction}`}, '2026-06-01T00:00:00Z', ${openedAt}, 10000000.00, 9900000.00, 90.000, 'KRW', ${input.bids.length}, ${input.bids.length}, true)`;
  await owner`insert into core.bid_submission ${owner(input.bids.map((bid, ordinal) => ({
    auction_revision_id: revision, auction_attempt_id: auction, opened_at: openedAt, roster_ordinal: ordinal,
    source_supplier_account_id: bid.party, supplier_party_id: bid.party, submitted_at: bid.submittedAt,
    amount: (bid.ratio * 9_000_000).toFixed(2), effective_amount: (bid.ratio * 9_000_000).toFixed(2), currency: "KRW",
    bid_rate: ((bid.ratio * 90) / 0.99).toFixed(3), source_status_code_value_id: 51, observation_id: revision,
  })))}`;
}

/** 배수를 0.9905부터 1.0025까지 고르게 흩은 경쟁 투찰이다. */
const spread = (index: number, step: number): number => 0.9905 + (((index * step) % 61) * 2) / 10_000;

/** 셋이 함께 넣은 앞 석 달 회차다. 다음 값을 회차로 계산하는 최소 수(70)를 넘긴다. */
async function seedPastRounds(owner: TestSql): Promise<void> {
  for (let index = 0; index < 78; index += 1) {
    const day = `2026-0${6 + (index % 3)}-${String(1 + (index % 26)).padStart(2, "0")}`;
    await seedAuction(owner, {
      auction: index + 1, openedAt: `${day}T02:00:00Z`,
      bids: [
        ...PAST_SPLIT_PARTIES.map((party, order) => ({ party, ratio: 1.004 + order / 1000, submittedAt: `${day}T00:00:00Z` })),
        { party: COMPETITORS[0], ratio: spread(index, 7), submittedAt: null }, { party: COMPETITORS[1], ratio: spread(index, 23), submittedAt: null },
      ],
    });
  }
}

/** 9월에 개찰한 회차 하나를 더한다. 이미 넣은 공고의 값은 이 회차를 몰랐다. */
export async function addSeptemberRound(owner: TestSql, auction: number): Promise<void> {
  await owner.unsafe("set session_replication_role = replica");
  await seedAuction(owner, {
    auction, openedAt: "2026-09-02T02:00:00Z",
    bids: [...PAST_SPLIT_PARTIES.map((party) => ({ party, ratio: 1.004, submittedAt: "2026-09-01T00:00:00Z" })), { party: COMPETITORS[0], ratio: 0.9938, submittedAt: null }],
  });
  await owner.unsafe("set session_replication_role = origin");
}

const buildRow = (buildId: number, martName: string, rowCount: number, release = RELEASE): string => `
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at, computed_at,
      activated_at, row_count) overriding system value
  values (${buildId}, '${martName}', '${release}', 'mart-r1', '${"a".repeat(40)}', 'eat:auction-location-sigungu', 'active',
      '2026-09-30T00:30:00Z', '2026-09-30T00:30:00Z', '2026-09-30T00:35:00Z', '2026-09-30T00:36:00Z', ${rowCount});`;

/** 업체가 넣은 공고마다 세 방식의 칸을 둔다. 달 성적이 한 달뿐이라 9월 선정은 전국 1등 K2다(ADR 0124). */
function scoreRows(buildId: number, cell: number, release = RELEASE): string {
  return `
    insert into mart.value_model_score
      (build_id, supplier_party_id, award_month_kst, model_id, model_version, source, outcome, auction_count, expected_wins, replay_wins,
       expected_amount, replay_amount, actual_expected_wins, actual_replay_wins, actual_expected_amount, actual_replay_amount,
       wins_difference_low, wins_difference_high, amount_difference_low, amount_difference_high, computed_in_build_id, source_release_id, calc_version, computed_at)
    select ${buildId}, party, '2026-08-01', model, model || '-v1', 'replay', 'computed', 30, 3.250000, 3,
           31000000.00, 30000000.00, 2.000000, 2, 20000000.00, 19000000.00, -0.500000, 2.750000, -1500000.00, 23500000.00,
           ${buildId}, '${release}', 'vcr4', '2026-09-30T00:50:00Z'
      from unnest(array[${PAST_SPLIT_PARTIES.join(", ")}]) party cross join unnest(array['k2', 'v6', 'b0']) model;
    insert into mart.value_model_score_round
      (build_id, supplier_party_id, auction_attempt_id, auction_revision_id, award_month_kst, model_id, multiple_ten_thousandths, replay_awarded,
       in_sample, ticket_multiples, computed_in_build_id, source_release_id, calc_version, computed_at)
    select ${buildId}, entered.party, entered.auction, entered.auction + 1000, '2026-09-01', model.id, ${cell} + model.shift, true, false,
           case when model.id = 'k2' then (array[${cell}] || array(select generate_series(10182, 10200)))::smallint[] end,
           ${buildId}, '${release}', 'vcr4', '2026-09-30T00:50:00Z'
      from (values ${pastSplitNotices.flatMap((notice) => Object.keys(notice.submitted).map((party) => `(${party}, ${notice.auction})`)).join(", ")}) entered (party, auction)
     cross join (values ('k2', 0), ('b0', 4), ('v6', 8)) model (id, shift);`;
}

/** 모델을 다시 계산한 새 재생 성적으로 바꾼다. 칸이 모두 달라진다. */
export async function publishNextScores(owner: TestSql, cell: number): Promise<void> {
  await owner.unsafe("set session_replication_role = replica");
  await owner.unsafe(`
    update mart.build set status = 'superseded', superseded_at = '2026-09-30T01:00:00Z' where build_id = ${SCORE_BUILD};
    ${buildRow(SCORE_BUILD + 1, "value_model_score", 9, NEXT_RELEASE)}
    ${scoreRows(SCORE_BUILD + 1, cell, NEXT_RELEASE)}`);
  await owner.unsafe("set session_replication_role = origin");
}

async function seedPastValueSplit(owner: TestSql): Promise<void> {
  await owner.unsafe("set session_replication_role = replica");
  await owner.unsafe(identitySeed);
  await owner.unsafe(buildRow(ROUND_BUILD, "org_round_summary", pastSplitNotices.length));
  await owner.unsafe(buildRow(SCORE_BUILD, "value_model_score", 9));
  await seedPastRounds(owner);
  for (const { auction, openedAt, submitted } of pastSplitNotices) {
    await seedAuction(owner, {
      auction, openedAt,
      bids: [
        ...Object.entries(submitted).map(([party, submittedAt]) => ({ party: Number(party), ratio: 1.005, submittedAt: submittedAt ?? null })),
        { party: COMPETITORS[0], ratio: 0.9985, submittedAt: null }, { party: COMPETITORS[1], ratio: 0.9870, submittedAt: null },
      ],
    });
    await owner`insert into mart.org_round_summary
        (build_id, auction_attempt_id, auction_revision_id, organization_id, item_label, announced_at, opened_at, floor_rate, base_amount, planned_amount,
         currency, day_floor_amount, day_floor_bid_rate, winner_supplier_party_id, lineage_status)
      values (${ROUND_BUILD}, ${auction}, ${auction + 1000}, 301, '육류', '2026-08-20T00:00:00Z', ${openedAt}, 90.000, 10000000.00, 9900000.00,
         'KRW', 8910000.00, 89.1000, null, 'observed')`;
  }
  await owner.unsafe(scoreRows(SCORE_BUILD, PAST_SPLIT_MODEL_CELL));
  await owner.unsafe("set session_replication_role = origin");
}

export const pastValueSplitDatabase = disposableDatabase({
  task: "1416-past-value-split",
  migrationApplyCount: 1,
  seed: seedPastValueSplit,
});
