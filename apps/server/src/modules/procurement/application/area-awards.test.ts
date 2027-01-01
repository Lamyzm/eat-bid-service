import { describe, expect, test } from "bun:test";
import { bidRate, canonicalDecimal, fixedClock, krw, observedBidRate, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { createUnitOfWork } from "../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden, type RegisteredBusinessRecord } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { AREA_AWARDS_PAGE_SIZE, AreaAwardsCursorNotFound, ListMyAreaAwards, type AreaAwardsQuery } from "./area-awards";
import type { AreaAwardRoundQuery, AreaAwardRoundRecord, AreaAwardsReader } from "./area-awards-reader";
import type { AuctionLedgerReader } from "./auction-ledger-reader";
import type { CodeReferenceRecord } from "./auction-reader";
import type { BusinessAreaReader, BusinessAreaRecord } from "./business-area-reader";

const WORKSPACE = 4n;
const NOW = Temporal.Instant.from("2026-11-20T03:00:00Z");
const area = (codeValueId: bigint, code: string, label: string): CodeReferenceRecord => ({ codeValueId, code, scheme: "eat:eligibility-area", label });
const GYEONGNAM = area(7901n, "17000", "경남/전체");
const GWANGJU = area(7902n, "05000", "광주/전체");

const business = (registeredBusinessId: bigint, supplierPartyId: bigint | null): RegisteredBusinessRecord => ({
  registeredBusinessId,
  businessNumber: "9000000016",
  registeredAt: Temporal.Instant.from("2026-10-10T02:25:00Z"),
  supplier: supplierPartyId === null ? { kind: "unobserved" } : { kind: "linked", supplierPartyId },
  location: null,
});

function awarded(auctionAttemptId: bigint, overrides: Partial<AreaAwardRoundRecord["round"]> = {}): AreaAwardRoundRecord {
  return {
    round: {
      auctionAttemptId,
      openedAt: Temporal.Instant.from("2026-11-10T05:00:00Z"),
      organizationId: 41n,
      organizationLabel: "남산초",
      displayBidNo: `B-${auctionAttemptId}`,
      title: "농산물 구매",
      baseAmount: krw(canonicalDecimal("1000000.00", 2)),
      plannedAmount: krw(canonicalDecimal("990000.00", 2)),
      floorRate: bidRate(canonicalDecimal("90.000", 3)),
      rosterObserved: true,
      bidderCount: 4,
      lowestValidRate: observedBidRate("90.500"),
      lowestValidAmount: null,
      ownBidCount: 0,
      ownLowestRate: null,
      ownLowestAmount: null,
      ownLowestValidRate: null,
      validSupplierCount: 3,
      soloBid: "not-allowed",
      awardDecision: null,
      ...overrides,
    },
  };
}

function harness(options: { readonly rounds?: readonly AreaAwardRoundRecord[] } = {}) {
  const queries: AreaAwardRoundQuery[] = [];
  const winnerAsks: (readonly bigint[])[] = [];
  const businesses: RegisteredBusinessReader = {
    find: async () => { throw new Error("쓰지 않는다"); },
    list: async () => [business(3n, 7701n), business(5n, null)],
  };
  const areas: readonly BusinessAreaRecord[] = [
    { registeredBusinessId: 3n, source: "past-bids", areas: [GYEONGNAM] },
    { registeredBusinessId: 5n, source: "operator", areas: [GWANGJU] },
  ];
  const businessAreas: BusinessAreaReader = { read: async () => areas };
  const ledger: AuctionLedgerReader = {
    roundSummaryBasis: async () => ({ buildId: 601n, publicationsAfterBuild: 0, resultsThrough: null }),
    findBySupplier: async () => [],
    findByOrganization: async () => [],
    organizationExists: async () => true,
    findCodeReferences: async () => new Map(),
    listPassPeriods: async () => [],
  };
  const reader: AreaAwardsReader = {
    findRounds: async (_snapshot, query) => {
      queries.push(query);
      return options.rounds ?? [];
    },
    findRoundAreas: async (_snapshot, ids) => new Map(ids.map((id) => [id, [GYEONGNAM]])),
    findRoundWinners: async (_snapshot, query) => {
      winnerAsks.push(query.auctionAttemptIds);
      return new Map(query.auctionAttemptIds.map((id) => [id, { winner: { supplierPartyId: 7702n, label: "외부 업체" }, participantCount: 4 }]));
    },
    findAreaUse: async (_snapshot, input) => input.areaIds.map((id) => id === GWANGJU.codeValueId ? { area: GWANGJU, inUse: false } : { area: GYEONGNAM, inUse: true }),
  };
  const snapshot = createUnitOfWork({ transaction: (work) => work({} as never) });
  const useCase = new ListMyAreaAwards(snapshot, businesses, businessAreas, ledger, reader, fixedClock(NOW));
  const run = (query: Partial<AreaAwardsQuery> = {}) => Effect.runPromise(Effect.match(
    useCase.execute({ workspaceId: WORKSPACE, query: { businessIds: null, searchText: null, cursor: null, ...query } }),
    { onFailure: (left) => ({ _tag: "Left" as const, left }), onSuccess: (right) => ({ _tag: "Right" as const, right }) },
  ));
  return { queries, winnerAsks, run };
}

describe("내 지역 다른 공고", () => {
  test("고른 사업장의 지역만 묻고 넣은 공고는 계정의 모든 업체·사업장으로 뺀다", async () => {
    const { queries, run } = harness({});
    const result = await run({ businessIds: [3n] });
    if (result._tag !== "Right") throw new Error("목록 읽기가 실패했다");
    expect(queries[0]?.areaIds).toEqual([GYEONGNAM.codeValueId]);
    expect(queries[0]?.supplierPartyIds).toEqual([7701n]);
    expect(queries[0]?.registeredBusinessIds).toEqual([3n, 5n]);
    // 30일 창은 오늘(KST 11-20)을 포함해 10-22 00:00 KST부터다.
    expect(queries[0]?.openedFrom.toString()).toBe("2026-10-21T15:00:00Z");
    expect(result.right).toMatchObject({ fromDate: "2026-10-22", throughDate: "2026-11-20" });
    expect(result.right.businesses).toEqual([{ registeredBusinessId: 3n, areaSource: "past-bids" }]);
  });

  test("더 쓰이지 않는 옛 지역 코드는 사용 여부를 거짓으로 싣는다", async () => {
    const { run } = harness({});
    const result = await run();
    if (result._tag !== "Right") throw new Error("목록 읽기가 실패했다");
    expect(result.right.areas).toEqual([{ area: GYEONGNAM, inUse: true }, { area: GWANGJU, inUse: false }]);
  });

  test("낙찰로 판정한 회차만 줄이 되고 유찰·명단 미관측 회차는 빠진다", async () => {
    const { run } = harness({
      rounds: [
        awarded(8101n),
        // 하한 위 투찰이 없으면 유찰이다.
        awarded(8102n, { lowestValidRate: null, validSupplierCount: 0 }),
      ],
    });
    const result = await run();
    if (result._tag !== "Right") throw new Error("목록 읽기가 실패했다");
    expect(result.right.total).toBe(1);
    expect(result.right.rows[0]).toMatchObject({
      auctionAttemptId: 8101n,
      winner: { supplierPartyId: 7702n, label: "외부 업체" },
      participantCount: 4,
      eligibilityAreas: [GYEONGNAM],
    });
  });

  test("한 쪽은 30줄이고 쪽 키 다음부터 이어 읽으며 사라진 쪽 키는 입력 오류다", async () => {
    const rounds = Array.from({ length: AREA_AWARDS_PAGE_SIZE + 3 }, (_row, index) => awarded(BigInt(9100 - index)));
    const { run, winnerAsks } = harness({ rounds });
    const first = await run();
    if (first._tag !== "Right") throw new Error("목록 읽기가 실패했다");
    expect(first.right.rows).toHaveLength(AREA_AWARDS_PAGE_SIZE);
    // 낙찰 업체·참여 수는 명단을 다시 훑으므로 보이는 쪽의 회차만 묻는다.
    expect(winnerAsks[0]).toEqual(first.right.rows.map((row) => row.auctionAttemptId));
    expect(first.right.nextCursor).toBe(9071n);
    const second = await run({ cursor: 9071n });
    if (second._tag !== "Right") throw new Error("목록 읽기가 실패했다");
    expect(second.right.rows.map((row) => row.auctionAttemptId)).toEqual([9070n, 9069n, 9068n]);
    expect(second.right.nextCursor).toBeNull();
    const missing = await run({ cursor: 1n });
    expect(missing._tag === "Left" && missing.left instanceof AreaAwardsCursorNotFound).toBe(true);
  });

  test("남의 사업장을 고르면 회차를 읽기 전에 403이다", async () => {
    const { queries, run } = harness({});
    const result = await run({ businessIds: [99n] });
    expect(result._tag === "Left" && result.left instanceof RegisteredBusinessForbidden).toBe(true);
    expect(queries).toEqual([]);
  });
});
