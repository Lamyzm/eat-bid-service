/**
 * @module 책임: 개찰 하루 검사가 쓰는 격리 PostgreSQL의 하루치 공고 — 낙찰, 업체 1곳, 하한과 셋째 자리까지 같은 낙찰, 단가 예정가격, 유찰, 명단 없음, 공개 전, 개찰 전,
 * 격리, 취소와 하루 경계 —
 * 를 만든 이름·금액으로 심는다(#1293).
 *
 * ingest 원본 표는 API가 읽지 않으므로 외래 키를 끄고 채우지 않는다(`synthetic-volume.sql`과 같은 방식). CHECK 제약은 켜져 있다.
 */
import { disposableDatabase, type TestSql } from "./disposable-database.fixture";

/** 합성 사업자등록번호다. 검증번호 규칙만 만족하며 실재하는 업체의 번호가 아니다. */
export const OPENING_DAY_BUSINESS_NUMBER = "9000000016";
export const OPENING_DAY = "2026-09-10";
/** 14시(KST)다. 9시 공고는 명단이 공개됐고, 13시 50분 공고는 개찰 예정이 지났지만 공개 전이며, 15시 공고는 개찰 전이다. */
export const OPENING_DAY_NOW = "2026-09-10T05:00:00Z";
export const OPENING_DAY_ROUND_BUILD_ID = 610n;
export const OPENING_DAY_SCORE_BUILD_ID = 611n;

const MY_PARTY_ID = 7001;
const SIDO_ONE = 11;
const SIDO_TWO = 12;

interface SeedBid {
  readonly party: number;
  readonly name: string | null;
  readonly amount: string | null;
  readonly rate: string;
  readonly rank?: number;
  readonly withdrawn?: true;
}

interface SeedRound {
  readonly attempt: number;
  readonly openedAt: string;
  readonly status: string;
  readonly sido: number | null;
  /** 명단을 말하지 않는 옛 해석이면 null, 명단 공개 전이라 빈 명단을 받았으면 []이다. */
  readonly roster: readonly SeedBid[] | null;
  readonly awardOrdinal?: number;
  /** 비우면 9,950,000원이다. 추첨하지 않은 공고의 예정가격은 core에 null로 앉는다. */
  readonly planned?: string | null;
  readonly soloBid?: "allowed" | "not-allowed";
  readonly quarantined?: true;
}

const mine = (amount: string, rate: string): SeedBid => ({ party: MY_PARTY_ID, name: "업체 가", amount, rate });
const other = (party: number, name: string, amount: string | null, rate: string): SeedBid => ({ party, name, amount, rate });

/** 명단과 낙찰이 이미 자료에 있는 공고다. 공개 전·개찰 전 공고에도 이 명단을 붙여, 막는 것이 자료의 유무가 아니라 시각임을 확인한다. */
const leaked = { roster: [mine("9100000.00", "91.457"), other(7002, "업체 나", "9200000.00", "92.462")], awardOrdinal: 0 } as const;

/** 기초금액 10,000,000원, 예정가격 9,950,000원, 하한율 90%라 하한은 8,955,000원(89.5500%)이고 거리 한 칸(0.001%p)은 100원이다. */
export const openingDayRounds: readonly SeedRound[] = [
  // 원천이 정한 낙찰은 하한 이상 최저가(업체 가·다)가 아니라 업체 라다. 업체 마는 철회했고 업체 바는 금액을 관측하지 못했다.
  {
    attempt: 101, openedAt: "2026-09-10T00:00:00Z", status: "낙찰", sido: SIDO_ONE, awardOrdinal: 3,
    roster: [
      { ...mine("8960000.00", "90.050"), rank: 2 },
      other(7002, "업체 나", "8950000.00", "89.950"),
      other(7003, "업체 다", "8960000.00", "90.050"),
      other(7004, "업체 라", "9012000.50", "90.573"),
      { ...other(7005, "업체 마", "8957000.00", "90.020"), withdrawn: true },
      other(7006, "업체 바", null, "101.975"),
      // 내 업체의 둘째 줄이다. 내 값은 둘 가운데 낮은 줄 하나로만 낸다.
      mine("9100000.00", "91.457"),
    ],
  },
  { attempt: 102, openedAt: "2026-09-10T00:00:00Z", status: "낙찰", sido: SIDO_ONE, awardOrdinal: 0, roster: [other(7002, "업체 나", "9000000.00", "90.452")] },
  // 낙찰값과 하한이 소수 셋째 자리까지 같다. 하한과 같은 값, 1원 높은 낙찰, 0.01원 낮은 하한미달이 모두 거리 0이고, 109.99칸과 105칸은 100칸 하나다.
  {
    attempt: 114, openedAt: "2026-09-10T00:00:00Z", status: "낙찰", sido: SIDO_ONE, awardOrdinal: 1,
    roster: [
      other(7002, "업체 나", "8955000.00", "90.000"),
      other(7003, "업체 다", "8955001.00", "90.000"),
      other(7004, "업체 라", "8954999.99", "89.999"),
      other(7005, "업체 마", "8965999.00", "90.110"),
      other(7006, "업체 바", "8965500.00", "90.105"),
    ],
  },
  // 하한 이상이 한 곳뿐이고 단독입찰을 허용하지 않지만, eaT가 유찰이라고 적지 않았다. 우리가 유찰이라고 셈하지 않는다.
  { attempt: 103, openedAt: "2026-09-10T01:00:00Z", status: "입찰마감", sido: SIDO_ONE, soloBid: "not-allowed", roster: [other(7003, "업체 다", "9000000.00", "90.452")] },
  // 원천이 유찰이라고 적었고 명단은 비어 있다.
  { attempt: 104, openedAt: "2026-09-10T01:00:00Z", status: "유찰", sido: SIDO_TWO, planned: null, roster: [] },
  // 예정가격이 단가로 적혀 하한을 기초금액 대비로 옮길 수 없다.
  {
    attempt: 115, openedAt: "2026-09-10T01:00:00Z", status: "낙찰", sido: SIDO_TWO, awardOrdinal: 0, planned: "1250.00",
    roster: [other(7002, "업체 나", "1200.00", "96.000")],
  },
  // 명단은 받았지만 원천 낙찰 판정이 없다.
  {
    attempt: 105, openedAt: "2026-09-10T01:00:00Z", status: "입찰마감", sido: null,
    roster: [other(7002, "업체 나", "9000000.00", "90.452"), other(7003, "업체 다", "9001000.00", "90.462")],
  },
  // 개찰 예정이 지났지만 명단을 아직 받지 못했다. 113은 빈 명단을 받은 공고이고 유찰이 아니다.
  { attempt: 106, openedAt: "2026-09-10T02:00:00Z", status: "진행중", sido: SIDO_TWO, roster: null },
  { attempt: 113, openedAt: "2026-09-10T02:00:00Z", status: "입찰마감", sido: SIDO_TWO, soloBid: "not-allowed", planned: null, roster: [] },
  { attempt: 107, openedAt: "2026-09-10T04:50:00Z", status: "낙찰", sido: SIDO_ONE, ...leaked },
  { attempt: 108, openedAt: "2026-09-10T06:00:00Z", status: "낙찰", sido: SIDO_ONE, ...leaked },
  { attempt: 109, openedAt: "2026-09-10T00:00:00Z", status: "낙찰", sido: SIDO_ONE, quarantined: true, ...leaked },
  { attempt: 110, openedAt: "2026-09-10T00:00:00Z", status: "공고취소", sido: SIDO_ONE, roster: null },
  // KST 하루의 바깥이다. 앞날의 마지막 순간과 다음 날의 첫 순간이다.
  { attempt: 111, openedAt: "2026-09-09T14:59:59Z", status: "낙찰", sido: SIDO_ONE, ...leaked },
  { attempt: 112, openedAt: "2026-09-10T15:00:00Z", status: "낙찰", sido: SIDO_ONE, ...leaked },
  // 개찰일 목록이 덮는 366일의 첫 순간과 그 바로 앞이다.
  { attempt: 116, openedAt: "2025-09-09T15:00:00Z", status: "유찰", sido: SIDO_TWO, planned: null, roster: [] },
  { attempt: 117, openedAt: "2025-09-09T14:59:59Z", status: "유찰", sido: SIDO_TWO, planned: null, roster: [] },
];

const revisionOf = (attempt: number): number => attempt + 1000;

const identitySeed = `
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy) overriding system value values
    (1, 'eat:auction-location-sido', 'aT', 'source-managed', 'effective-dated'),
    (2, 'eat:auction-location-sigungu', 'aT', 'source-managed', 'effective-dated'),
    (3, 'eat:organization', 'aT', 'source-managed', 'effective-dated'),
    (4, 'eat:supplier-account', 'aT', 'source-managed', 'effective-dated'),
    (5, 'eat:bid-status', 'aT', 'source-managed', 'effective-dated'),
    (6, 'eat:withdrawal-flag', 'aT', 'source-managed', 'effective-dated'),
    (7, 'eat:solo-bid-method', 'aT', 'source-managed', 'effective-dated'),
    (8, 'eat:business-number', 'aT', 'source-managed', 'effective-dated');
  insert into core.code_value (code_value_id, code_scheme_id, code) overriding system value values
    (${SIDO_ONE}, 1, '01'), (${SIDO_TWO}, 1, '02'), (21, 2, '101'), (31, 3, 'ORG-1'), (41, 4, 'ACCOUNT'),
    (51, 5, '002'), (61, 6, 'N'), (62, 6, 'Y'), (71, 7, '001'), (72, 7, '002'), (81, 8, '${OPENING_DAY_BUSINESS_NUMBER}');
  insert into core.code_label_observation (code_value_id, label, language, observed_at, observation_id) values
    (${SIDO_ONE}, '가온도', 'und', '2026-09-01T00:00:00Z', 1), (${SIDO_TWO}, '나래도', 'und', '2026-09-01T00:00:00Z', 1),
    (21, '가온시', 'und', '2026-09-01T00:00:00Z', 1), (31, '가온중학교', 'und', '2026-09-01T00:00:00Z', 1);
  insert into core.organization (organization_id, type, canonical_name) overriding system value values (301, 'school', null);
  insert into core.organization_identifier (organization_id, code_value_id, observation_id) values (301, 31, 1);
  insert into core.supplier_party (supplier_party_id, type, business_number_code_value_id) overriding system value
  select party, 'company', case when party = ${MY_PARTY_ID} then 81 end from generate_series(${MY_PARTY_ID}, ${MY_PARTY_ID + 5}) party;
  insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
  values ('00000000-0000-0000-0000-000000001293', 'eat', 'eat-2026-09-10', 'planned', '2026-09-10T00:00:00Z');
`;

async function seedRound(owner: TestSql, round: SeedRound): Promise<void> {
  const revision = revisionOf(round.attempt);
  const planned = round.planned === undefined ? "9950000.00" : round.planned;
  // 회차 요약은 예정가격이 단가인 공고의 두 비율을 만들지 않는다(dataplane `amounts_comparable`).
  const comparable = planned === "9950000.00";
  const count = round.roster?.length ?? null;
  await owner`insert into core.auction_attempt (auction_attempt_id, source_system, external_bid_id) overriding system value
    values (${round.attempt}, 'eat', ${`external-${round.attempt}`})`;
  await owner`insert into core.auction_revision
      (auction_revision_id, auction_attempt_id, normalized_record_id, observation_id, content_sha256, display_bid_no, source_status, title,
       announced_at, opened_at, base_amount, planned_amount, floor_rate, currency, roster_submission_count, source_roster_size, lineage_observed)
    overriding system value
    values (${revision}, ${round.attempt}, ${revision}, ${revision}, ${revision.toString(16).padStart(64, "0")}, ${`가상-${round.attempt}`}, ${round.status},
       ${`합성 공고 ${round.attempt}`}, '2026-09-01T00:00:00Z', ${round.openedAt}, 10000000.00, ${planned}, 90.000, 'KRW', ${count}, ${count}, true)`;
  if (round.soloBid !== undefined) {
    await owner`insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
      values (${revision}, ${round.soloBid === "allowed" ? 71 : 72}, 'solo_bid_method')`;
  }
  for (const [ordinal, bid] of (round.roster ?? []).entries()) {
    await owner`insert into core.bid_submission
        (auction_revision_id, auction_attempt_id, opened_at, roster_ordinal, source_supplier_account_id, supplier_party_id, amount, effective_amount,
         currency, bid_rate, rank, source_status_code_value_id, withdrawal_code_value_id, observation_id, supplier_label)
      values (${revision}, ${round.attempt}, ${round.openedAt}, ${ordinal}, ${bid.party}, ${bid.party}, ${bid.amount ?? "10000000043768.00"}, ${bid.amount},
         'KRW', ${bid.rate}, ${bid.rank ?? null}, 51, ${bid.withdrawn === true ? 62 : 61}, ${revision}, ${bid.name})`;
  }
  const awarded = round.awardOrdinal === undefined ? undefined : round.roster?.[round.awardOrdinal];
  if (awarded !== undefined) {
    await owner`insert into core.award_decision
        (auction_revision_id, auction_attempt_id, awarded_roster_ordinal, source_supplier_account_id, supplier_party_id, awarded_at, awarded_amount,
         currency, awarded_rate, source_status_code_value_id, observation_id)
      values (${revision}, ${round.attempt}, ${round.awardOrdinal ?? 0}, ${awarded.party}, ${awarded.party}, ${round.openedAt}, ${awarded.amount},
         'KRW', ${awarded.rate}, 51, ${revision})`;
  }
  await owner`insert into mart.org_round_summary
      (build_id, auction_attempt_id, auction_revision_id, organization_id, item_label, announced_at, opened_at, floor_rate, base_amount, planned_amount,
       currency, day_floor_amount, day_floor_bid_rate, awarded_bid_rate, winner_supplier_party_id, lineage_status, quarantine_reason, region_sido_code_value_id, region_sigungu_code_value_id)
    values (${OPENING_DAY_ROUND_BUILD_ID}, ${round.attempt}, ${revision}, 301, '육류', '2026-09-01T00:00:00Z', ${round.openedAt}, 90.000, 10000000.00,
       ${planned}, 'KRW', trunc(${planned}::numeric * 0.9, 2),
       case when ${comparable} then round(90.000 * ${planned}::numeric / 10000000.00, 4) end,
       case when ${comparable} then round(${awarded?.rate ?? null}::numeric * ${planned}::numeric / 10000000.00, 4) end,
       ${awarded?.party ?? null}, 'observed', ${round.quarantined === true ? "opening-gap-over-45-days" : null},
       ${round.sido}, ${round.sido === SIDO_ONE ? 21 : null})`;
}

/**
 * 지난달 성적으로 이 달의 모델을 고르고 공고마다 모델별 재생 값을 둔다. 넣지 않은 공고(102)와 공개 전 공고(107·108)의 값도 자료에는 있지만 응답에
 * 나가면 안 된다.
 */
const scoreSeed = `
  insert into mart.value_model_score
    (build_id, supplier_party_id, award_month_kst, model_id, model_version, source, outcome, auction_count, expected_wins, replay_wins,
     expected_amount, replay_amount, actual_expected_wins, actual_replay_wins, actual_expected_amount, actual_replay_amount,
     wins_difference_low, wins_difference_high, amount_difference_low, amount_difference_high, computed_in_build_id, source_release_id, calc_version, computed_at)
  select ${OPENING_DAY_SCORE_BUILD_ID}, ${MY_PARTY_ID}, '2026-08-01', model, model || '-v1', 'replay', 'computed', 30, 3.250000, 3,
         31000000.00, 30000000.00, 2.000000, 2, 20000000.00, 19000000.00, -0.500000, 2.750000, -1500000.00, 23500000.00,
         ${OPENING_DAY_SCORE_BUILD_ID}, '00000000-0000-0000-0000-000000001293', 'vcr4', '2026-09-10T00:50:00Z'
    from unnest(array['k2', 'v6', 'b0']) model;
  insert into mart.value_model_score_round
    (build_id, supplier_party_id, auction_attempt_id, auction_revision_id, award_month_kst, model_id, multiple_ten_thousandths, replay_awarded,
     in_sample, computed_in_build_id, source_release_id, calc_version, computed_at)
  select ${OPENING_DAY_SCORE_BUILD_ID}, ${MY_PARTY_ID}, attempt, attempt + 1000, '2026-09-01', model, 9925, attempt = 101, false,
         ${OPENING_DAY_SCORE_BUILD_ID}, '00000000-0000-0000-0000-000000001293', 'vcr4', '2026-09-10T00:50:00Z'
    from unnest(array[101, 102, 107, 108]) attempt cross join unnest(array['k2', 'v6', 'b0']) model`;

function buildSeed(buildId: bigint, martName: string): string {
  return `
    insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at, computed_at,
        activated_at, row_count) overriding system value
    values (${buildId}, '${martName}', '00000000-0000-0000-0000-000000001293', 'mart-r1', '${"a".repeat(40)}', 'eat:auction-location-sigungu', 'active',
        '2026-09-10T00:30:00Z', '2026-09-10T00:30:00Z', '2026-09-10T00:35:00Z', '2026-09-10T00:36:00Z', ${openingDayRounds.length})`;
}

export async function seedOpeningDay(owner: TestSql): Promise<void> {
  await owner.unsafe("set session_replication_role = replica");
  await owner.unsafe(identitySeed);
  await owner.unsafe(buildSeed(OPENING_DAY_ROUND_BUILD_ID, "org_round_summary"));
  await owner.unsafe(buildSeed(OPENING_DAY_SCORE_BUILD_ID, "value_model_score"));
  for (const round of openingDayRounds) await seedRound(owner, round);
  await owner.unsafe(scoreSeed);
  await owner.unsafe("set session_replication_role = origin");
}

export const openingDayDatabase = disposableDatabase({
  task: "1293-opening-day",
  migrationApplyCount: 1,
  seed: seedOpeningDay,
});
