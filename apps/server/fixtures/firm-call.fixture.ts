/** @module 책임: 업체 통화 통합 시험이 함께 쓰는 업체·지역·합계·낙찰 공고 자료와, 시각을 옮길 수 있는 use case 묶음을 소유한다. 이름과 금액은 지어낸 값이다. */
import { maxOperatorCallListFirms } from "@eatbid/contracts";
import { Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";

import type { withAccountDatabase } from "./account.fixture";
import { createUnitOfWork } from "../src/platform/database/unit-of-work";
import { DrizzleFirmPeriodReader } from "../src/modules/procurement/shared/firm-period/infrastructure/drizzle/drizzle-firm-period-reader";
import { DrizzleAccountRepository, type AccountDatabase } from "../src/modules/account/infrastructure/drizzle/drizzle-account-repository";
import { DrizzleOperatorTaskReader } from "../src/modules/account/infrastructure/drizzle/drizzle-operator-task-reader";
import { ListedFirms } from "../src/modules/account/shared/listed-firms/application/listed-firms";
import { DrizzleListedFirmStore } from "../src/modules/account/shared/listed-firms/infrastructure/drizzle/drizzle-listed-firm-store";
import { EditCallList } from "../src/modules/account/operator-firm-call/application/edit-call-list";
import { ReadCallFirms } from "../src/modules/account/operator-firm-call/application/read-call-firms";
import { RunFirmCall } from "../src/modules/account/operator-firm-call/application/run-firm-call";
import { SeatCustomers } from "../src/modules/account/operator-firm-call/application/seat-customers";
import { DrizzleFirmCallReader } from "../src/modules/account/operator-firm-call/infrastructure/drizzle/drizzle-firm-call-reader";
import { DrizzleFirmCallStore } from "../src/modules/account/operator-firm-call/infrastructure/drizzle/drizzle-firm-call-store";
import { ManageFirmPhones } from "../src/modules/account/operator-firm-phone/application/manage-firm-phones";
import { DrizzleFirmPhoneStore } from "../src/modules/account/operator-firm-phone/infrastructure/drizzle/drizzle-firm-phone-store";

type Databases = Parameters<Parameters<typeof withAccountDatabase>[0]>[0];
type Client = Databases["api"];

export const GIMHAE = 9103n;
const CHANGWON = 9104n;
export const MEAT = 9202n;
/** 김해에서 육류를 주로 넣는 두 업체, 창원에서 육류를 주로 넣는 업체, 기간 안에 넣은 공고가 없어 합계가 없는 업체다. */
export const FOOD = 501n;
export const MEATS = 502n;
export const TRADE = 503n;
export const QUIET = 504n;
const RIVAL = 599n;

/** 낙찰값과 가장 가까웠던 공고로 나와야 하는 것이다. */
export const CLOSEST_ATTEMPT = 802n;

const seed = `
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value
  values (91, 'eat:eligibility-area', 'eat', 'immutable', 'open'), (92, 'eatbid:auction-item', 'eatbid', 'product-managed', 'effective-dated');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value
  values (${GIMHAE}, 91, '15653'), (${CHANGWON}, 91, '15714'), (${MEAT}, 92, '육류');
  insert into core.supplier_party (supplier_party_id, type)
  overriding system value
  values (${FOOD}, 'company'), (${MEATS}, 'company'), (${TRADE}, 'company'), (${QUIET}, 'company'), (${RIVAL}, 'company');
  insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
  values ('0f8fad5b-d9cb-469f-a165-70867728950e', 'eat-900', 'release-900', 'planned', '2026-12-31T15:00:00Z');
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at)
  overriding system value
  values (901, 'firm_round_entry', '0f8fad5b-d9cb-469f-a165-70867728950e', 'v1', repeat('a', 40), 'eat:eligibility-area', 'building', '2026-12-31T15:00:00Z', '2026-12-31T15:00:00Z');
  insert into mart.firm_period_summary (
    build_id, supplier_party_id, period_from_kst, period_through_kst, supplier_label, bid_count, awarded_count, average_award_count,
    next_rank_count, below_floor_count, last_opened_at, seat_area_code_value_ids, main_area_code_value_id, main_area_bid_count,
    single_item_bid_count, several_item_bid_count, first_item_code_value_id, first_item_bid_count,
    recommendable_bid_count, unknown_floor_bid_count)
  select 901, party, '2026-01-01', '2026-12-31', label, bids, 1, 2, 1, 1, '2026-12-30T02:00:00Z', array[area], area, bids, bids, 0, ${MEAT}, bids, bids / 2, 0
    from (values (${FOOD}::bigint, '예시푸드', 30, ${GIMHAE}::bigint), (${MEATS}, '예시축산', 20, ${GIMHAE}), (${TRADE}, '보기유통', 10, ${CHANGWON}))
      as firm(party, label, bids, area);`;

interface NextRankRound {
  readonly attempt: bigint;
  readonly openedAt: string;
  readonly awarded: readonly [rate: string, amount: string];
  readonly own: readonly [rate: string, amount: string];
  /** 낙찰 업체와 그 업체 사이에 다른 업체가 넣은 값이다. */
  readonly between?: string;
}

const rounds: readonly NextRankRound[] = [
  // 낙찰 업체와 같은 금액을 넣었다. 값 때문에 밀린 공고가 아니다.
  { attempt: 801n, openedAt: "2026-11-01T02:00:00Z", awarded: ["90.0000", "900000"], own: ["90.0000", "900000"] },
  { attempt: CLOSEST_ATTEMPT, openedAt: "2026-11-02T15:30:00Z", awarded: ["90.0000", "9000000"], own: ["90.0100", "9001000"] },
  // 차이 금액은 더 작지만 기초금액이 작아 비율로는 더 멀다.
  { attempt: 803n, openedAt: "2026-11-03T02:00:00Z", awarded: ["90.0000", "90000"], own: ["90.0200", "90020"] },
  // 더 가깝지만 사이에 다른 업체가 있어 바로 다음 순위가 아니다.
  { attempt: 804n, openedAt: "2026-11-04T02:00:00Z", awarded: ["90.0000", "900000"], own: ["90.0050", "900050"], between: "90.0020" },
  // 합계를 센 기간 앞의 공고다.
  { attempt: 805n, openedAt: "2025-12-31T14:59:00Z", awarded: ["90.0000", "900000"], own: ["90.0010", "900010"] },
];

function roundSql({ attempt, openedAt, awarded, own, between }: NextRankRound): string {
  const bid = (ordinal: number, party: bigint, amount: string) =>
    `(${attempt}, ${attempt}, '${openedAt}', ${ordinal}, ${party}, ${party}, ${amount}, ${amount}, 'KRW', 90, ${ordinal + 1}, 51, ${attempt})`;
  const entry = (party: bigint, rate: string) =>
    `(901, ${party}, '${openedAt}', ${attempt}, 41, 3, 3, ${rate}, ${awarded[0]}, 'above-floor', ${RIVAL})`;
  return `
  insert into core.auction_attempt (auction_attempt_id, source_system, external_bid_id) overriding system value values (${attempt}, 'eat', 'external-${attempt}');
  insert into core.auction_revision
    (auction_revision_id, auction_attempt_id, normalized_record_id, observation_id, content_sha256, source_status, title, opened_at, currency, lineage_observed)
  overriding system value
  values (${attempt}, ${attempt}, ${attempt}, ${attempt}, '${attempt.toString(16).padStart(64, "0")}', 'CLOSED', '합성 공고', '${openedAt}', 'KRW', true);
  insert into core.bid_submission
    (auction_revision_id, auction_attempt_id, opened_at, roster_ordinal, source_supplier_account_id, supplier_party_id, amount, effective_amount,
     currency, bid_rate, rank, source_status_code_value_id, observation_id)
  values ${bid(0, RIVAL, awarded[1])}, ${bid(1, FOOD, own[1])};
  insert into core.award_decision
    (auction_revision_id, auction_attempt_id, awarded_roster_ordinal, source_supplier_account_id, supplier_party_id, awarded_at, awarded_amount, currency,
     awarded_rate, source_status_code_value_id, observation_id)
  values (${attempt}, ${attempt}, 0, ${RIVAL}, ${RIVAL}, '${openedAt}', ${awarded[1]}, 'KRW', 90, 51, ${attempt});
  insert into mart.firm_round_entry
    (build_id, supplier_party_id, opened_at, auction_attempt_id, organization_id, roster_size, submission_count, bid_base_rate, awarded_bid_rate, result,
     winner_supplier_party_id)
  values ${entry(FOOD, own[0])}${between === undefined ? "" : `, ${entry(MEATS, between)}`};`;
}

/** 상호는 그 업체의 가장 최근 투찰 줄에 적힌 이름이다. */
const latestNames = `
  insert into core.bid_submission
    (auction_revision_id, auction_attempt_id, opened_at, roster_ordinal, source_supplier_account_id, supplier_party_id, amount, effective_amount,
     currency, bid_rate, rank, source_status_code_value_id, observation_id, supplier_label)
  select 810, 810, '2026-12-30T02:00:00Z', ordinal, party, party, 900000, 900000, 'KRW', 90, ordinal + 1, 51, 810, label
    from (values (0, ${FOOD}::bigint, '예시푸드'), (1, ${MEATS}, '예시축산'), (2, ${TRADE}, '보기유통')) as firm(ordinal, party, label);`;

/** 통화할 업체와 합계, 낙찰값과 가까웠던 공고를 심고 build를 활성으로 둔다. */
export async function seedFirms(owner: Databases["owner"]): Promise<void> {
  await owner.unsafe(seed);
  // 수집 출처까지 지어내지 않으려고 core 줄의 외래 키 검사만 잠시 끈다.
  await owner.unsafe("set session_replication_role = replica");
  await owner.unsafe(rounds.map(roundSql).join("\n"));
  await owner.unsafe(latestNames);
  await owner.unsafe("set session_replication_role = origin");
  await owner.unsafe(`
    update mart.build set status = 'verified', computed_at = '2026-12-31T16:00:00Z', row_count = 3 where build_id = 901;
    update mart.build set status = 'active', activated_at = '2026-12-31T16:01:00Z' where build_id = 901;`);
}

/** 전화에 쓸 번호 하나를 적어 둔 업체로 만든다. 통화를 시작하기 전에 적은 번호다. */
export async function giveFirmPhone(owner: Databases["owner"], principalId: bigint, supplierPartyId: bigint): Promise<void> {
  await owner.unsafe(`
    insert into app.operator_firm_phone_source
      (supplier_party_id, source, phone_number, confirmed_on, chosen_at, saved_by_principal_id, updated_at)
    values (${supplierPartyId}, 'website', '055-900-0000', '2027-01-01', '2027-01-01T00:00:00Z', ${principalId}, '2027-01-01T00:00:00Z')`);
}

export async function signUp(api: Client, subject: string): Promise<{ readonly workspaceId: bigint; readonly principalId: bigint }> {
  const accounts = new DrizzleAccountRepository(drizzle({ client: api }) as unknown as AccountDatabase);
  const created = await accounts.initializeAccount({ subject, workspaceName: "내 워크스페이스" });
  return { workspaceId: created.workspace.workspaceId, principalId: created.principalId };
}

export const run = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(effect);
export const failureOf = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(Effect.flip(effect));

/** 운영과 같은 조립이다. 시각만 시험이 옮긴다. */
export function callDesk(api: Client, options: {
  readonly limit?: number;
  readonly store?: (store: DrizzleFirmCallStore) => DrizzleFirmCallStore;
} = {}) {
  const database = drizzle({ client: api });
  const readCommitted = createUnitOfWork({ transaction: (work) => database.transaction((transaction) => work(transaction)) });
  const snapshot = createUnitOfWork({
    transaction: (work) => database.transaction((transaction) => work(transaction), { isolationLevel: "repeatable read", accessMode: "read only" }),
  });
  let now = Temporal.Instant.from("2027-01-04T01:00:00Z");
  const clock = { now: () => now };
  const reader = new DrizzleFirmCallReader();
  const store = options.store?.(new DrizzleFirmCallStore()) ?? new DrizzleFirmCallStore();
  const periods = new DrizzleFirmPeriodReader();
  const seats = new SeatCustomers(snapshot, reader, periods, new DrizzleOperatorTaskReader(database as unknown as AccountDatabase));
  const limit = options.limit ?? maxOperatorCallListFirms;
  return {
    at: (text: string) => { now = Temporal.Instant.from(text); },
    list: new EditCallList(readCommitted, reader, store, seats, clock, limit),
    calls: new RunFirmCall(readCommitted, reader, store, seats, clock, limit),
    phones: new ManageFirmPhones(readCommitted, new DrizzleFirmPhoneStore(), clock),
    read: new ReadCallFirms(
      snapshot, reader, new ListedFirms(periods, new DrizzleListedFirmStore()), periods, { counted: async () => new Map() }, seats, clock,
    ),
  };
}
