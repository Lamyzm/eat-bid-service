// docker PostgreSQL이 필요한 통합 테스트다. 지역 값 목록의 재료를 읽는 세 문장이 어느 공고와 투찰을 고르는지, 그 재료로 목록이 만들어지는지 본다(ADR 0147, #1434).
import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";

import { disposableDatabase, type TestSql } from "../../fixtures/disposable-database.fixture";
import { AreaValueLists } from "../modules/procurement/shared/value-split/application/area-value-lists";
import { AREA_VALUE_LIST } from "../modules/procurement/shared/value-split/domain/area-value-list";
import { DrizzleAreaListReader } from "../modules/procurement/shared/value-split/infrastructure/drizzle/drizzle-area-list-reader";
import { createUnitOfWork, type TransactionDriver } from "../platform/database/unit-of-work";

// 참가제한지역 코드다. 앞 두 자리가 시도이고 뒤가 000이면 그 시도의 전체다.
const SIDO_NORTH = 9_100;
const NORTH = 9_101;
const NORTH_SMALL = 9_102;
const SIDO_SOUTH = 9_103;
const SOUTH = 9_104;
/** 값을 받은 적이 있는 고객의 업체와, 경쟁 업체 둘이다. */
const CUSTOMER = 5001;
const RIVAL = 7001;
const SECOND_RIVAL = 7002;

interface PastNotice {
  readonly auction: number;
  readonly areas?: readonly number[];
  readonly openedAt?: string;
  readonly floorRate?: string;
  readonly plannedAmount?: string;
  /** (업체, 투찰률)이다. 예정가격이 기초금액과 같아 투찰률 ÷ 90이 하한 기준 배수다. */
  readonly bids?: readonly (readonly [party: number, rate: string])[];
  /** 앞선 관측이다. 같은 공고의 최신 개정본이 아니므로 어느 재료에도 들지 않아야 한다. */
  readonly stale?: boolean;
}

/** 북쪽 한 지역에는 목록 하나를 만들 만큼 공고가 있다. 같은 시도의 작은 지역과 남쪽은 그만큼 없다. */
const NORTH_NOTICES = AREA_VALUE_LIST.minimumNotices;
const special: readonly PastNotice[] = [
  // 값을 받은 고객이 넣은 공고, 받지 않고 넣은 공고, 고객 혼자 넣은 공고, 개정본이 둘인 공고다.
  { auction: 201, bids: [[CUSTOMER, "90.000"], [RIVAL, "90.900"]] },
  { auction: 202, bids: [[CUSTOMER, "90.000"], [RIVAL, "90.900"]] },
  { auction: 203, bids: [[CUSTOMER, "90.000"]] },
  { auction: 204, areas: [SOUTH], bids: [[RIVAL, "93.600"]], stale: true },
  { auction: 204, areas: [SOUTH, NORTH], bids: [[RIVAL, "91.800"], [SECOND_RIVAL, "0.000"]] },
  { auction: 301, areas: [NORTH_SMALL] },
  { auction: 401, areas: [SOUTH] },
  { auction: 402, areas: [] },
];
const northAmongSpecial = 4;
const plainNorth = Array.from({ length: NORTH_NOTICES - northAmongSpecial }, (_, index): PastNotice =>
  ({ auction: 1000 + index, bids: [[RIVAL, (89.4 + (index % 9) / 10).toFixed(3)], [SECOND_RIVAL, (90.1 + (index % 7) / 10).toFixed(3)]] }));
/** 창 밖(8월, 12월), 값을 내지 않는 하한율, 추첨 범위를 벗어난 예정가격이다. 어느 묶음에도 들지 않는다. */
const outside: readonly PastNotice[] = [
  { auction: 501, openedAt: "2026-08-31T02:00:00Z" }, { auction: 502, openedAt: "2026-12-01T02:00:00Z" },
  { auction: 503, floorRate: "88.000" }, { auction: 504, plannedAmount: "1040000.00" },
];
/** 목록을 물을, 아직 개찰하지 않은 공고다. */
const asked: readonly PastNotice[] = [[901, [SOUTH, NORTH]], [902, [NORTH_SMALL]], [903, []]]
  .map(([auction, areas]) => ({ auction: auction as number, areas: areas as number[], openedAt: "2026-12-20T02:00:00Z", bids: [] }));

async function seedNotice(owner: TestSql, notice: PastNotice): Promise<void> {
  const { auction, areas = [NORTH], openedAt = "2026-10-15T02:00:00Z", floorRate = "90.000", plannedAmount = "1000000.00", bids = [[RIVAL, "90.900"]] } = notice;
  const revision = auction + (notice.stale === true ? 10_000 : 20_000);
  await owner`insert into core.auction_attempt (auction_attempt_id, source_system, external_bid_id) overriding system value
    values (${auction}, 'eat', ${`external-${auction}`}) on conflict do nothing`;
  await owner`insert into core.auction_revision
      (auction_revision_id, auction_attempt_id, normalized_record_id, observation_id, content_sha256, display_bid_no, source_status, title,
       announced_at, opened_at, base_amount, planned_amount, floor_rate, currency, roster_submission_count, source_roster_size, lineage_observed)
    overriding system value
    values (${revision}, ${auction}, ${revision}, ${revision}, ${revision.toString(16).padStart(64, "0")}, ${`가상-${auction}`}, '입찰마감',
       ${`합성 공고 ${auction}`}, '2026-08-01T00:00:00Z', ${openedAt}, 1000000.00, ${plannedAmount}, ${floorRate}, 'KRW', ${bids.length}, ${bids.length}, true)`;
  if (areas.length > 0) {
    await owner`insert into core.auction_revision_code_value ${owner(areas.map((area) => ({ auction_revision_id: revision, code_value_id: area, role: "eligibility_area" })))}`;
  }
  if (bids.length > 0) {
    await owner`insert into core.bid_submission ${owner(bids.map(([party, rate], ordinal) => ({
      auction_revision_id: revision, auction_attempt_id: auction, opened_at: openedAt, roster_ordinal: ordinal, source_supplier_account_id: party,
      supplier_party_id: party, submitted_at: null, amount: "900000.00", effective_amount: "900000.00", currency: "KRW", bid_rate: rate,
      source_status_code_value_id: 51, observation_id: revision,
    })))}`;
  }
}

async function seedNotices(owner: TestSql): Promise<void> {
  // ingest 원본 표는 이 읽기가 보지 않으므로 외래 키를 끄고 채우지 않는다(`past-value-split.fixture.ts`와 같은 방식). CHECK 제약은 켜져 있다.
  await owner.unsafe("set session_replication_role = replica");
  await owner.unsafe(`
    insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy) overriding system value values
      (8, 'eat:business-number', 'aT', 'source-managed', 'effective-dated'), (21, 'eat:eligibility-area', 'eat', 'immutable', 'open');
    insert into core.code_value (code_value_id, code_scheme_id, code) overriding system value values
      (81, 8, '9000000016'), (${SIDO_NORTH}, 21, '15000'), (${NORTH}, 21, '15653'), (${NORTH_SMALL}, 21, '15661'), (${SIDO_SOUTH}, 21, '16000'), (${SOUTH}, 21, '16010');
    insert into core.supplier_party (supplier_party_id, type, business_number_code_value_id) overriding system value values
      (${CUSTOMER}, 'company', 81), (${RIVAL}, 'company', null), (${SECOND_RIVAL}, 'company', null);
    insert into app.principal (principal_id) overriding system value values (1);
    insert into app.workspace (workspace_id, name) overriding system value values (1, '지어낸 계정');
    insert into app.registered_business (registered_business_id, workspace_id, business_number, registered_by_principal_id) overriding system value
      values (11, 1, '9000000016', 1);
    insert into app.value_split_assignment (split_scope, workspace_id, registered_business_id, auction_attempt_id, base_amount, assignment_sequence,
      floor_rate, multiple_ten_thousandths, amount, reason, method, method_version, rule_version, assigned_at)
    select 'notice', 1, 11, auction, 1000000.00, 1, 90.000, 10000, 900000.00, 'own', 'learned', 'k2-1', 'notice-split-1', '2026-10-14T00:00:00Z'
      from unnest(array[201, 203]) auction;`);
  for (const notice of [...plainNorth, ...special, ...outside, ...asked]) await seedNotice(owner, notice);
  await owner.unsafe("set session_replication_role = origin");
}

const { withDatabase, expectOwnedContainersCleanedUp } = disposableDatabase({ task: "1434-area-list", migrationApplyCount: 1, seed: seedNotices });

describe("지역 값 목록의 재료를 읽는 SQL", () => {
  test("석 달 창의 최신 개정본만 읽고 값을 받은 고객이 그 공고에 넣은 투찰을 경쟁에서 빼며, 공고가 모자란 지역은 넓은 묶음으로 목록을 만든다", async () => {
    await withDatabase(async ({ api }) => {
      const snapshot = createUnitOfWork(drizzle({ client: api }) as TransactionDriver);
      const reader = new DrizzleAreaListReader();
      const window = { openedFrom: Temporal.Instant.from("2026-08-31T15:00:00Z"), openedBefore: Temporal.Instant.from("2026-11-30T15:00:00Z") };
      const north = { areaId: BigInt(NORTH), sidoId: BigInt(SIDO_NORTH) };

      const notices = new Map((await snapshot.run((handle) => reader.notices(handle, window))).map((notice) => [notice.auctionAttemptId, notice.area]));
      expect(notices.size).toBe(NORTH_NOTICES + 3);
      // 두 지역에 걸친 공고는 코드가 앞선 북쪽에만 센다.
      expect([201n, 204n, 301n, 401n, 402n].map((id) => notices.get(id))).toEqual([
        north, north, { areaId: BigInt(NORTH_SMALL), sidoId: BigInt(SIDO_NORTH) }, { areaId: BigInt(SOUTH), sidoId: BigInt(SIDO_SOUTH) }, null,
      ]);

      const rounds = await snapshot.run((handle) => reader.rounds(handle, { ...window, auctionAttemptIds: [201n, 202n, 203n, 204n, 501n, 503n] }));
      expect(new Map(rounds.map((round) => [round.auctionAttemptId, round.competitorRatios.map(String)]))).toEqual(new Map([
        [201n, ["1.01000000"]], [202n, ["1.00000000", "1.01000000"]], [203n, []], [204n, ["1.02000000"]],
      ]));
      expect(new Set(rounds.map((round) => round.openedMonthKst))).toEqual(new Set(["2026-10"]));
      expect(await snapshot.run((handle) => reader.areasOf(handle, [901n, 903n, 999n]))).toEqual(new Map([[901n, north]]));

      const lists = new AreaValueLists(snapshot, reader, fixedClock(Temporal.Instant.from("2026-12-06T01:00:00Z")));
      const [own, sido, nation] = [await lists.listFor(901n), await lists.listFor(902n), await lists.listFor(903n)];
      expect(own).toMatchObject({ basisPeriod: "2026-09~2026-11", noticeCount: NORTH_NOTICES });
      expect([sido.noticeCount, nation.noticeCount]).toEqual([NORTH_NOTICES + 1, NORTH_NOTICES + 3]);
      for (const { cells } of [own, sido, nation]) expect(new Set(cells).size).toBe(AREA_VALUE_LIST.length);
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);
});
