/**
 * @module 책임: 지난 공고의 값 검사가 쓰는 격리 PostgreSQL의 공고 — 계정의 업체 셋이 앞 석 달에 넣은 회차와 9월 공고 — 와 재생 성적을 지어낸 금액으로
 * 심는다(#1416, #1571).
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
  /** 실제로 넣은 업체다. */
  readonly entered: readonly (typeof PAST_SPLIT_PARTIES)[number][];
  /**
   * `none`은 K2를 계산하지 못한 달이고, `without-list`는 재생 작업이 값 목록을 아직 만들지 않은 줄이다. `not-scored`는 오늘 개찰해 재생 작업이 아직 읽지 않은
   * 공고라 어느 방식의 줄도 없다. 적지 않으면 목록까지 있다.
   */
  readonly k2?: "none" | "without-list" | "not-scored";
}

/** 204, 206, 208의 번호는 시험이 적는다. */
export const pastSplitNotices: readonly PastSplitNotice[] = [
  { auction: 201, openedAt: "2026-09-08T02:00:00Z", entered: [7001, 7002, 7003] },
  { auction: 202, openedAt: "2026-09-09T02:00:00Z", entered: [7001, 7002, 7003] },
  { auction: 203, openedAt: "2026-09-10T02:00:00Z", entered: [7002] },
  { auction: 204, openedAt: "2026-09-11T02:00:00Z", entered: [7001, 7002] },
  { auction: 205, openedAt: "2026-09-02T02:00:00Z", entered: [7001, 7002, 7003] },
  { auction: 206, openedAt: "2026-09-14T02:00:00Z", entered: [7002], k2: "none" },
  { auction: 207, openedAt: "2026-09-15T02:00:00Z", entered: [7001, 7002], k2: "without-list" },
  { auction: 208, openedAt: "2026-09-16T02:00:00Z", entered: [7003], k2: "none" },
  { auction: 209, openedAt: "2026-09-30T02:00:00Z", entered: [7001, 7002], k2: "not-scored" },
];

/** 9월 공고의 공고지역 시·도다. */
const SIDO = 91;

const identitySeed = `
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy) overriding system value values
    (3, 'eat:organization', 'aT', 'source-managed', 'effective-dated'),
    (4, 'eat:supplier-account', 'aT', 'source-managed', 'effective-dated'),
    (5, 'eat:bid-status', 'aT', 'source-managed', 'effective-dated'),
    (6, 'eat:eligibility-area', 'aT', 'source-managed', 'effective-dated'),
    (7, 'eatbid:auction-item', 'eatbid', 'product-managed', 'effective-dated'),
    (8, 'eat:business-number', 'aT', 'source-managed', 'effective-dated'),
    (9, 'eat:auction-location-sido', 'aT', 'source-managed', 'effective-dated');
  insert into core.code_value (code_value_id, code_scheme_id, code) overriding system value values
    (31, 3, 'ORG-1'), (41, 4, 'ACCOUNT'), (51, 5, '002'), (61, 6, 'AREA-1'), (71, 7, 'ITEM-1'), (${SIDO}, 9, '48'),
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

/**
 * 기초금액 10,000,000원, 예정가격 9,900,000원, 하한율 90%라 하한은 하한 기준 배수 0.9900이다. 배수를 투찰률(소수 셋째 자리)로 옮겨 적는다. 모든 공고의
 * 지역과 품목이 같다.
 */
async function seedAuction(owner: TestSql, input: {
  readonly auction: number;
  /** 공고가 올라온 시각이다. 차례를 정할 투찰은 이 달 앞 1년의 것을 센다. */
  readonly announcedAt: string;
  /** 마감은 개찰 한 시간 전이다. 마감 전에 화면에서 본 번호만 본 값으로 세므로 마감 시각이 있어야 한다. */
  readonly openedAt: string;
  readonly bids: readonly { readonly party: number; readonly ratio: number }[];
}): Promise<void> {
  const { auction, announcedAt, openedAt } = input;
  const revision = auction + 1000;
  await owner`insert into core.auction_attempt (auction_attempt_id, source_system, external_bid_id) overriding system value
    values (${auction}, 'eat', ${`external-${auction}`})`;
  await owner`insert into core.auction_revision
      (auction_revision_id, auction_attempt_id, normalized_record_id, observation_id, content_sha256, display_bid_no, source_status, title,
       announced_at, deadline_at, opened_at, base_amount, planned_amount, floor_rate, currency, roster_submission_count, source_roster_size, lineage_observed)
    overriding system value
    values (${revision}, ${auction}, ${revision}, ${revision}, ${revision.toString(16).padStart(64, "0")}, ${`가상-${auction}`}, '입찰마감',
       ${`합성 공고 ${auction}`}, ${announcedAt}, ${openedAt}::timestamptz - interval '1 hour', ${openedAt}, 10000000.00, 9900000.00, 90.000, 'KRW', ${input.bids.length}, ${input.bids.length}, true)`;
  await owner`insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
    values (${revision}, 61, 'eligibility_area'), (${revision}, 71, 'item')`;
  await owner`insert into core.bid_submission ${owner(input.bids.map((bid, ordinal) => ({
    auction_revision_id: revision, auction_attempt_id: auction, opened_at: openedAt, roster_ordinal: ordinal,
    source_supplier_account_id: bid.party, supplier_party_id: bid.party,
    amount: (bid.ratio * 9_000_000).toFixed(2), effective_amount: (bid.ratio * 9_000_000).toFixed(2), currency: "KRW",
    bid_rate: ((bid.ratio * 90) / 0.99).toFixed(3), source_status_code_value_id: 51, observation_id: revision,
  })))}`;
}

/** 배수를 0.9905부터 1.0025까지 고르게 흩은 경쟁 투찰이다. */
const spread = (index: number, step: number): number => 0.9905 + (((index * step) % 61) * 2) / 10_000;

/** 앞 석 달 회차다. 7001과 7002는 모두 넣었고 7003은 다섯 번에 한 번만 넣어, 차례를 정할 투찰 수가 앞의 두 업체의 절반이 되지 않는다. */
async function seedPastRounds(owner: TestSql): Promise<void> {
  for (let index = 0; index < 78; index += 1) {
    const day = `2026-0${6 + (index % 3)}-${String(1 + (index % 26)).padStart(2, "0")}`;
    await seedAuction(owner, {
      auction: index + 1, announcedAt: `${day}T00:00:00Z`, openedAt: `${day}T02:00:00Z`,
      bids: [
        ...PAST_SPLIT_PARTIES.filter((party) => party !== 7003 || index % 5 === 0).map((party, order) => ({ party, ratio: 1.004 + order / 1000 })),
        { party: COMPETITORS[0], ratio: spread(index, 7) }, { party: COMPETITORS[1], ratio: spread(index, 23) },
      ],
    });
  }
}

/** 9월에 개찰한 회차 하나를 더한다. 9월 공고의 차례는 올라온 달 앞의 투찰로 정해 이 회차를 세지 않는다. */
export async function addSeptemberRound(owner: TestSql, auction: number): Promise<void> {
  await owner.unsafe("set session_replication_role = replica");
  await seedAuction(owner, {
    auction, announcedAt: "2026-09-01T00:00:00Z", openedAt: "2026-09-02T02:00:00Z",
    bids: [...PAST_SPLIT_PARTIES.map((party) => ({ party, ratio: 1.004 })), { party: COMPETITORS[0], ratio: 0.9938 }],
  });
  await owner.unsafe("set session_replication_role = origin");
}

const buildRow = (buildId: number, martName: string, rowCount: number, release = RELEASE): string => `
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at, computed_at,
      activated_at, row_count) overriding system value
  values (${buildId}, '${martName}', '${release}', 'mart-r1', '${"a".repeat(40)}', 'eat:auction-location-sigungu', 'active',
      '2026-09-30T00:30:00Z', '2026-09-30T00:30:00Z', '2026-09-30T00:35:00Z', '2026-09-30T00:36:00Z', ${rowCount});`;

/** 9월 공고의 재생 성적이 든 K2 값 목록이다. 첫 칸이 그 업체의 K2이고 나머지 열아홉 칸은 모두 낙찰하지 못하는 값이다. */
const listSql = (cell: string): string => `(array[${cell}] || array(select generate_series(10182, 10200)))::smallint[]`;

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
           case when model.id = 'k2' and entered.k2 <> 'without-list' then ${listSql(String(cell))} end,
           ${buildId}, '${release}', 'vcr4', '2026-09-30T00:50:00Z'
      from (values ${pastSplitNotices.flatMap((notice) => notice.entered.map((party) => `(${party}, ${notice.auction}, '${notice.k2 ?? "listed"}')`)).join(", ")}) entered (party, auction, k2)
     cross join (values ('k2', 0), ('b0', 4), ('v6', 8)) model (id, shift)
     where entered.k2 <> 'not-scored' and (model.id <> 'k2' or entered.k2 <> 'none');`;
}

/** 공고의 투찰 명단을 숨기거나 되돌린다. 예정가격은 나왔고 명단은 아직 수집하지 못한 때를 만든다. */
export async function moveRoster(owner: TestSql, auction: number, direction: "away" | "back"): Promise<void> {
  const [from, to] = direction === "away" ? [auction + 1000, auction + 9000] : [auction + 9000, auction + 1000];
  await owner.unsafe(`
    set session_replication_role = replica;
    update core.bid_submission set auction_revision_id = ${to} where auction_revision_id = ${from};
    set session_replication_role = origin`);
}

/** 재생 작업이 빠져 있던 값 목록을 채운다. */
export async function fillMissingLists(owner: TestSql): Promise<void> {
  await owner.unsafe(`
    update mart.value_model_score_round set ticket_multiples = ${listSql("multiple_ten_thousandths")}
     where build_id = ${SCORE_BUILD} and model_id = 'k2' and ticket_multiples is null`);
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
  for (const { auction, openedAt, entered } of pastSplitNotices) {
    await seedAuction(owner, {
      auction, announcedAt: "2026-09-01T00:00:00Z", openedAt,
      bids: [
        ...entered.map((party) => ({ party, ratio: 1.005 })),
        { party: COMPETITORS[0], ratio: 0.9985 }, { party: COMPETITORS[1], ratio: 0.9870 },
      ],
    });
    await owner`insert into mart.org_round_summary
        (build_id, auction_attempt_id, auction_revision_id, organization_id, item_label, announced_at, opened_at, floor_rate, base_amount, planned_amount,
         currency, day_floor_amount, day_floor_bid_rate, winner_supplier_party_id, lineage_status, region_sido_code_value_id)
      values (${ROUND_BUILD}, ${auction}, ${auction + 1000}, 301, '육류', '2026-08-20T00:00:00Z', ${openedAt}, 90.000, 10000000.00, 9900000.00,
         'KRW', 8910000.00, 89.1000, null, 'observed', ${SIDO})`;
  }
  await owner.unsafe(scoreRows(SCORE_BUILD, PAST_SPLIT_MODEL_CELL));
  await owner.unsafe("set session_replication_role = origin");
}

export const pastValueSplitDatabase = disposableDatabase({
  task: "1416-past-value-split",
  migrationApplyCount: 1,
  seed: seedPastValueSplit,
});
