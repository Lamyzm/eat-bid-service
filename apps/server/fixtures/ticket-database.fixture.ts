/**
 * @module 책임: 번호표 검사가 쓰는 격리 PostgreSQL의 자료(사업장 열 곳을 등록한 계정, 같은 자리에 들었고 사업장이 없는 계정 둘, 하한 90% 열린 공고, 지난 투찰, 활성 K2 값 build)를
 * 지어낸 번호로 심는다(#1551).
 *
 * ingest 원본 표는 API가 읽지 않으므로 외래 키를 끄고 채우지 않는다(`opening-day.fixture.ts`와 같은 방식). CHECK 제약은 켜져 있다.
 */
import { drizzle } from "drizzle-orm/postgres-js";

import { DecideTicketValues } from "../src/modules/procurement/shared/value-split/application/decide-ticket-values";
import { DrizzleTicketStore } from "../src/modules/procurement/shared/value-split/infrastructure/drizzle/drizzle-ticket-store";
import type { ValueReadFailure } from "../src/modules/procurement/shared/value-reads/application/value-reads";
import { createUnitOfWork, type TransactionDriver, type UnitOfWork } from "../src/platform/database/unit-of-work";
import { disposableDatabase, type TestSql } from "./disposable-database.fixture";
import { AREA_CODE, OTHER_AREA_CODE, shopOf, type TicketShop } from "./ticket-values.fixture";
import { valueReads } from "./value-reads.fixture";

/** 계정 1의 사업장 열 곳이다. 등록 21~30, 번호 9100000001~10, 업체 501~510이다. */
export const TEN_SHOPS: readonly TicketShop[] = Array.from({ length: 10 }, (_, index) => shopOf(index + 1, { workspaceId: 1n }));
export const NOTICE_COUNT = 40;
/** 열린 공고 번호다. 모두 같은 지역·같은 품목이고 기초금액만 다르다. */
export const NOTICE_IDS: readonly bigint[] = Array.from({ length: NOTICE_COUNT }, (_, index) => BigInt(index + 1));
/** 시드가 적는 기초금액과 같은 식이다. */
export const baseAmountOf = (auctionAttemptId: bigint): string => String(3_000_000n + auctionAttemptId * 137_003n);
export const revisionOf = (auctionAttemptId: bigint): bigint => auctionAttemptId + 1_000n;

const RELEASE = "00000000-0000-4000-8000-000000001551";
const [MODEL_BUILD, OLD_BUILD, ACTIVE_BUILD] = [901, 902, 903];
/** 값 줄을 실제로 계산한 앞 build의 계산 시각이다. 활성 build는 이 줄들을 옮겨 담았다. */
export const LIST_COMPUTED_AT = "2026-12-04T04:10:00Z";
const ACTIVE_COMPUTED_AT = "2026-12-06T00:10:00Z";

const seed = `
  set session_replication_role = replica;
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy) overriding system value values
    (3, 'eat:eligibility-area', 'aT', 'source-managed', 'effective-dated'),
    (87, 'eat:business-number', 'aT', 'source-managed', 'effective-dated'),
    (756, 'eatbid:auction-item', 'eatbid', 'product-managed', 'effective-dated');
  insert into core.code_value (code_value_id, code_scheme_id, code) overriding system value
  select id, scheme, code from (values (411, 3, '${AREA_CODE}'), (412, 3, '${OTHER_AREA_CODE}'), (1402, 756, '육류')) as area (id, scheme, code)
  union all select 5000 + n, 87, (9100000000 + n)::text from generate_series(1, 10) n;
  insert into core.supplier_party (supplier_party_id, type, business_number_code_value_id) overriding system value
  select 500 + n, 'company', 5000 + n from generate_series(1, 10) n;

  insert into app.principal (principal_id) overriding system value values (1);
  insert into app.workspace (workspace_id, name) overriding system value values (1, '계정 가'), (2, '계정 나'), (3, '계정 다');
  insert into app.account_pass (workspace_id, starts_at, ends_at, reason, created_by_principal_id, created_at)
  select workspace_id, '2026-09-01T00:00:00Z', '2027-06-01T00:00:00Z', 'pilot', 1, '2026-09-01T00:00:00Z' from app.workspace;
  insert into app.account_seat (workspace_id, region_code_value_id, item_code_value_id, added_at, added_by_principal_id)
  select workspace_id, 411, 1402, '2026-09-01T00:00:00Z', 1 from app.workspace;
  insert into app.registered_business (registered_business_id, workspace_id, business_number, registered_at, registered_by_principal_id)
  overriding system value
  select 20 + n, 1, (9100000000 + n)::text, timestamptz '2026-10-01T00:00:00Z' + n * interval '1 minute', 1 from generate_series(1, 10) n;

  insert into core.auction_attempt (auction_attempt_id, source_system, external_bid_id) overriding system value
  select n, 'eat', 'ticket-' || n from generate_series(1, ${NOTICE_COUNT}) n;
  insert into core.auction_revision
    (auction_revision_id, auction_attempt_id, normalized_record_id, observation_id, content_sha256, source_status, title, announced_at, deadline_at,
     opened_at, base_amount, floor_rate, currency, lineage_observed, posted_at) overriding system value
  select 1000 + n, n, 1000 + n, 1000 + n, lpad(to_hex(n), 64, '0'), '진행중', '합성 공고 ' || n, '2026-12-04T00:00:00Z', '2026-12-10T01:00:00Z',
         '2026-12-10T02:00:00Z', 3000000 + n * 137003, 90.000, 'KRW', false, '2026-12-04T03:00:00Z'
    from generate_series(1, ${NOTICE_COUNT}) n;
  insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
  select 1000 + n, 411, 'eligibility_area' from generate_series(1, ${NOTICE_COUNT}) n
  union all select 1000 + n, 1402, 'item' from generate_series(1, ${NOTICE_COUNT}) n;

  -- 지난 투찰: n번 사업장은 10~11월에 이 지역 공고 (60 - n)건을 넣었다.
  insert into core.auction_attempt (auction_attempt_id, source_system, external_bid_id) overriding system value
  select 10000 + k, 'eat', 'past-' || k from generate_series(1, 60) k;
  insert into core.auction_revision
    (auction_revision_id, auction_attempt_id, normalized_record_id, observation_id, content_sha256, source_status, title, announced_at, opened_at,
     base_amount, floor_rate, currency, lineage_observed) overriding system value
  select 20000 + k, 10000 + k, 20000 + k, 20000 + k, lpad(to_hex(10000 + k), 64, '0'), '낙찰', '지난 공고 ' || k, '2026-10-01T00:00:00Z',
         timestamptz '2026-10-02T02:00:00Z' + k * interval '1 day', 1000000, 90.000, 'KRW', false
    from generate_series(1, 60) k;
  insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
  select 20000 + k, 411, 'eligibility_area' from generate_series(1, 60) k
  union all select 20000 + k, 1402, 'item' from generate_series(1, 60) k;
  insert into core.bid_submission
    (auction_revision_id, auction_attempt_id, opened_at, roster_ordinal, source_supplier_account_id, supplier_party_id, amount, currency, bid_rate,
     source_status_code_value_id, observation_id)
  select 20000 + k, 10000 + k, timestamptz '2026-10-02T02:00:00Z' + k * interval '1 day', n, 500 + n, 500 + n, 900000, 'KRW', 90.100, 1, 20000 + k
    from generate_series(1, 10) n cross join lateral generate_series(1, 60 - n) k;

  insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
  values ('${RELEASE}', 'eat', 'eat-ticket', 'planned', '2026-12-04T00:00:00Z');
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, status, as_of, started_at, computed_at, activated_at,
      superseded_at, row_count) overriding system value
  values
    (${MODEL_BUILD}, 'learned_pick_model', '${RELEASE}', 'lp-1', repeat('a', 40), 'active', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z',
      '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z', null, 1),
    (${OLD_BUILD}, 'learned_pick_value', '${RELEASE}', 'lp-1', repeat('b', 40), 'superseded', '2026-12-04T04:00:00Z', '2026-12-04T04:00:00Z',
      '${LIST_COMPUTED_AT}', '2026-12-04T04:11:00Z', '2026-12-06T00:11:00Z', 1),
    (${ACTIVE_BUILD}, 'learned_pick_value', '${RELEASE}', 'lp-2', repeat('b', 40), 'active', '2026-12-06T00:00:00Z', '2026-12-06T00:00:00Z',
      '${ACTIVE_COMPUTED_AT}', '2026-12-06T00:11:00Z', null, 1);
  insert into mart.learned_pick_model
    (build_id, award_month_kst, weights, weights_format, model_sha256, trained_by, research_freeze_sha256, research_code_hash, train_from_month_kst,
     train_to_month_kst, validation_month_kst, validation_b0_ratio, lambda_value, chosen_step, train_unit_count, past_round_count, memory_window_months,
     memory_minimum_rounds, torch_version, torch_seed, numpy_seed)
  values (${MODEL_BUILD}, '2026-12-01', '\\x6e707a'::bytea, 'npz-v1', '0123456789ab' || repeat('0', 52), 'research-freeze', repeat('5', 64), 'c31b5654dfefd367',
     '2025-06-01', '2026-10-01', '2026-11-01', 1.047613, 1.0000, 600, 52194, 282436, 3, 70, null, 7, 20261204);
  insert into mart.learned_pick_value_firm (build_id, supplier_party_id, outcome)
  select ${ACTIVE_BUILD}, 500 + n, 'computed' from generate_series(1, 10) n;
  -- 업체와 공고마다 첫 칸이 다르고, 다음 값은 13칸씩 위다.
  insert into mart.learned_pick_value
    (build_id, supplier_party_id, auction_attempt_id, auction_revision_id, multiple_ten_thousandths, expected_position_wins, memory_round_count,
     model_build_id, ticket_multiples, computed_in_build_id)
  select ${ACTIVE_BUILD}, 500 + n, a, 1000 + a, own.cell, 0.5, 300, ${MODEL_BUILD},
         array(select (own.cell + step * 13)::smallint from generate_series(0, 19) step order by step), ${OLD_BUILD}
    from generate_series(1, 10) n cross join generate_series(1, ${NOTICE_COUNT}) a
    cross join lateral (select 9900 + (n * 7 + a * 3) % 40 as cell) own;
  -- 직접 적은 번호와 새로 받을 번호가 부딪히지 않게 한다.
  select setval(pg_get_serial_sequence('app.registered_business', 'registered_business_id'), 1000);
  set session_replication_role = origin;
`;

export const ticketDatabase = disposableDatabase({
  task: "1551-tickets",
  migrationApplyCount: 1,
  seed: async (owner) => { await owner.unsafe(seed); },
});

/** 트리거와 외래 키를 끄고 고친다. 활성 build의 줄은 트리거가 막는다. */
export async function rewrite(owner: TestSql, statement: string): Promise<void> {
  await owner.unsafe(`set session_replication_role = replica; ${statement}; set session_replication_role = origin;`);
}

/** 실제 저장소로 돌리는 관문이다. `statements`는 이 관문이 보낸 문장 수이고, `failures`가 비지 않으면 값이 읽지 못함으로 닫힌 것이다. */
export function databaseGate(api: TestSql) {
  const statements = { count: 0 };
  const failures: ValueReadFailure[] = [];
  const database = drizzle({ client: api });
  const driver = {
    transaction: (work: (transaction: object) => Promise<unknown>) => database.transaction((transaction) => work(new Proxy(transaction, {
      get: (target, key) => {
        if (key !== "execute") return Reflect.get(target, key, target);
        return (query: Parameters<typeof target.execute>[0]) => { statements.count += 1; return target.execute(query); };
      },
    }))),
  } as unknown as TransactionDriver;
  const transactions: UnitOfWork = createUnitOfWork(driver);
  return { gate: new DecideTicketValues(transactions, new DrizzleTicketStore(), valueReads({ failures })), statements, failures };
}
