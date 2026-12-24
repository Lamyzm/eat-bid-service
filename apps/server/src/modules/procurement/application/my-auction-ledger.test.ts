import { describe, expect, test } from "bun:test";
import { myAuctionLedgerV1ResponseSchema } from "@eatbid/contracts";
import { bidRate, canonicalDecimal, fixedClock, krw, observedBidRate, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { createUnitOfWork } from "../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden, type RegisteredBusinessRecord } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { kstDate } from "../domain/kst-day";
import { kstMonth } from "../domain/kst-month";
import { toMyAuctionLedgerResponse } from "../presentation/http/my-auction-ledger.presenter";
import type { AuctionLedgerFactRecord, AuctionLedgerReader } from "./auction-ledger-reader";
import type { LearnedPickReader } from "./learned-pick-reader";
import { GetMyAuctionLedger, MY_AUCTION_LEDGER_PAGE_SIZE, MyAuctionLedgerQueryInvalid, type MyAuctionLedgerQuery } from "./my-auction-ledger";
import { ListMyAuctionLedgerArrivals } from "./my-auction-ledger-arrivals";
import type { MyAuctionLedgerReader, MyLedgerArrivals, ObservedLedgerRoundRecord } from "./my-auction-ledger-reader";
import { myAuctionLedgerResultOf } from "./my-auction-ledger-result";

const WORKSPACE = 4n;
const NOW = Temporal.Instant.from("2026-11-20T03:00:00Z");

const business = (registeredBusinessId: bigint, supplierPartyId: bigint | null): RegisteredBusinessRecord => ({
  registeredBusinessId,
  businessNumber: "9000000016",
  registeredAt: Temporal.Instant.from("2026-10-10T02:25:00Z"),
  supplier: supplierPartyId === null ? { kind: "unobserved" } : { kind: "linked", supplierPartyId },
  location: null,
});

function fact(auctionAttemptId: bigint, supplierPartyId: bigint, overrides: Partial<AuctionLedgerFactRecord> = {}): AuctionLedgerFactRecord {
  return {
    auctionAttemptId,
    supplierPartyId,
    openedAt: Temporal.Instant.from("2026-11-05T05:00:00Z"),
    organizationId: 41n,
    organizationLabel: "남산초",
    displayBidNo: `B-${auctionAttemptId}`,
    title: "농산물 구매",
    baseAmount: krw(canonicalDecimal("1000000.00", 2)),
    plannedAmount: krw(canonicalDecimal("990000.00", 2)),
    floorRate: bidRate(canonicalDecimal("90.000", 3)),
    rosterObserved: true,
    bidderCount: 3,
    lowestValidRate: observedBidRate("90.002"),
    ownBidCount: 1,
    ownLowestRate: observedBidRate("90.002"),
    ownLowestValidRate: observedBidRate("90.002"),
    validSupplierCount: 2,
    soloBid: "not-allowed",
    awardDecision: null,
    winnerParty: null,
    ...overrides,
  };
}

function round(auctionAttemptId: bigint, overrides: Partial<AuctionLedgerFactRecord> = {}): ObservedLedgerRoundRecord["round"] {
  const { supplierPartyId: _party, ...rest } = fact(auctionAttemptId, 0n, { ownBidCount: 0, ownLowestRate: null, ownLowestValidRate: null, ...overrides });
  return rest;
}

function harness(options: {
  readonly businesses?: readonly RegisteredBusinessRecord[];
  readonly roster?: readonly AuctionLedgerFactRecord[];
  readonly observed?: readonly ObservedLedgerRoundRecord[];
  readonly arrivals?: MyLedgerArrivals;
  readonly learned?: LearnedPickReader;
}) {
  const reads: string[] = [];
  const businesses: RegisteredBusinessReader = {
    find: async () => { throw new Error("쓰지 않는다"); },
    list: async () => options.businesses ?? [business(3n, 7701n)],
  };
  const ledger: AuctionLedgerReader = {
    roundSummaryBasis: async () => ({ buildId: 601n, publicationsAfterBuild: 0, resultsThrough: null }),
    findBySupplier: async () => [],
    findByOrganization: async () => [],
    organizationExists: async () => true,
    findCodeReferences: async () => new Map(),
    listPassPeriods: async () => [],
  };
  const reader: MyAuctionLedgerReader = {
    findRosterFacts: async (_snapshot, input) => {
      reads.push("roster");
      // 창은 실제 reader처럼 개찰 시각으로 자른다 — 하루 조건(#1242)이 창을 좁히는지 본다.
      return (options.roster ?? []).filter((row) => input.supplierPartyIds.includes(row.supplierPartyId)
        && Temporal.Instant.compare(row.openedAt, input.openedFrom) >= 0
        && Temporal.Instant.compare(row.openedAt, input.openedBefore) < 0);
    },
    findObservedRounds: async (_snapshot, input) => {
      reads.push("observed");
      // 창은 실제 reader처럼 개찰 시각으로 자른다 — 장부 창과 개찰 전 창이 같은 회차를 두 번 내지 않는지 본다.
      return (options.observed ?? []).filter((row) => input.registeredBusinessIds.includes(row.registeredBusinessId)
        && Temporal.Instant.compare(row.round.openedAt, input.openedFrom) >= 0
        && Temporal.Instant.compare(row.round.openedAt, input.openedBefore) < 0);
    },
    listMonthKeys: async () => {
      reads.push("months");
      return [
        ...(options.roster ?? []).map((row) => ({ month: "2026-11", key: { source: "roster" as const, auctionAttemptId: row.auctionAttemptId, supplierPartyId: row.supplierPartyId } })),
        ...(options.observed ?? []).map((row) => ({ month: "2026-11", key: { source: "observation" as const, auctionAttemptId: row.round.auctionAttemptId, registeredBusinessId: row.registeredBusinessId } })),
      ];
    },
    listChangedKeys: async () => options.arrivals ?? { kind: "rows", keys: [], throughBuildId: 602n },
  };
  const learned: LearnedPickReader = options.learned ?? {
    read: async () => ({ valueBuild: null, byAuction: new Map() }),
  };
  const snapshot = createUnitOfWork({ transaction: (work) => work({} as never) });
  const useCase = new GetMyAuctionLedger(snapshot, businesses, ledger, reader, learned, fixedClock(NOW));
  const query = (overrides: Partial<MyAuctionLedgerQuery> = {}): MyAuctionLedgerQuery => ({
    month: kstMonth("2026-11"),
    businessIds: null,
    result: null,
    searchText: null,
    cursor: null,
    ids: null,
    includeBeforeOpening: false, includeBeforePass: false,
    includeOpeningDay: false,
    ...overrides,
  });
  const run = (overrides: Partial<MyAuctionLedgerQuery> = {}) => Effect.runPromise(Effect.match(useCase.execute({ workspaceId: WORKSPACE, query: query(overrides) }), {
    onFailure: (left) => ({ _tag: "Left" as const, left }),
    onSuccess: (right) => ({ _tag: "Right" as const, right }),
  }));
  const arrivals = new ListMyAuctionLedgerArrivals(snapshot, businesses, reader, fixedClock(NOW));
  const runArrivals = (businessIds: readonly bigint[] | null = null) =>
    Effect.runPromise(arrivals.execute({ workspaceId: WORKSPACE, month: null, businessIds, sinceBuildId: 601n }));
  return { reads, run, runArrivals };
}

describe("결과 말 판정", () => {
  const outcomeAwarded = { state: "awarded", winning: null } as const;
  test("명단에 내 줄이 없으면 명단을 봤는지로 명단 대기와 모름을 가른다", () => {
    expect(myAuctionLedgerResultOf({ outcome: outcomeAwarded, own: null }, false)).toBe("roster-pending");
    expect(myAuctionLedgerResultOf({ outcome: outcomeAwarded, own: null }, true)).toBe("unknown");
  });

  test("낙찰·유찰·하한 아래·하한 위를 그 순서로 가린다", () => {
    const own = (won: boolean, belowFloor: boolean | null) => ({ value: null, won, belowFloor });
    expect(myAuctionLedgerResultOf({ outcome: outcomeAwarded, own: own(true, true) }, true)).toBe("won");
    expect(myAuctionLedgerResultOf({ outcome: { state: "failed" }, own: own(false, false) }, true)).toBe("failed");
    expect(myAuctionLedgerResultOf({ outcome: outcomeAwarded, own: own(false, true) }, true)).toBe("below-floor");
    expect(myAuctionLedgerResultOf({ outcome: outcomeAwarded, own: own(false, false) }, true)).toBe("above-floor");
    expect(myAuctionLedgerResultOf({ outcome: { state: "undetermined" }, own: own(false, false) }, true)).toBe("unknown");
  });
});

/** 11월 공고에 9월까지 배운 모형이 미리 낸 값이다. 물은 회차를 남겨 개찰 전 줄을 묻지 않는지 본다. */
function priorValues(asked: bigint[]): LearnedPickReader {
  return {
    read: async (input) => {
      asked.push(...input.auctionAttemptIds);
      return {
        valueBuild: { buildId: 900n, computedAt: Temporal.Instant.from("2026-11-01T00:00:00Z") },
        byAuction: new Map(input.auctionAttemptIds.map((id) => [id, {
          kind: "value" as const,
          multipleTenThousandths: 10000,
          memoryRounds: 300,
          model: {
            modelBuildId: 77n,
            sha256: "0123456789abcdef".repeat(4),
            trainedBy: "operational" as const,
            codeVersion: "learned-pick-2026.12.0",
            openedMonth: kstMonth("2026-11"),
            trainingFromMonth: kstMonth("2023-10"),
            trainingThroughMonth: kstMonth("2026-09"),
            validationMonth: kstMonth("2026-10"),
            validationRatioToB0: canonicalDecimal("1.065600", 6),
          },
        }])),
      };
    },
  };
}

describe("이용권 없는 계정의 지난 값(include=before-pass, #1150)", () => {
  test("물으면 이용권 밖 지난 줄에 미리 낸 값을 싣고 eatbid 칸은 그대로 이용권 밖이다", async () => {
    const asked: bigint[] = [];
    const { run } = harness({ roster: [fact(8101n, 7701n)], learned: priorValues(asked) });
    const result = await run({ includeBeforePass: true });
    if (result._tag !== "Right") throw new Error("성공해야 한다");
    const row = result.right.rows[0];
    expect(row?.eatbid).toEqual({ state: "none", reason: "outside-pass" });
    expect(row?.beforePass?.modelVersion).toBe("0123456789ab");
    expect(asked).toEqual([8101n]);
  });

  test("묻지 않으면 줄에 칸이 없고 학습 값도 읽지 않는다", async () => {
    const asked: bigint[] = [];
    const { run } = harness({ roster: [fact(8101n, 7701n)], learned: priorValues(asked) });
    const result = await run();
    if (result._tag !== "Right") throw new Error("성공해야 한다");
    expect(result.right.rows[0] !== undefined && "beforePass" in result.right.rows[0]).toBe(false);
    expect(asked).toEqual([]);
  });

  test("개찰 전 줄은 물어도 이용권 없이 값을 읽지 않는다", async () => {
    const asked: bigint[] = [];
    const upcoming = { registeredBusinessId: 3n, round: round(8301n, { openedAt: Temporal.Instant.from("2026-11-25T05:00:00Z") }) };
    const { run } = harness({ observed: [upcoming], learned: priorValues(asked) });
    const result = await run({ includeBeforeOpening: true, includeBeforePass: true });
    if (result._tag !== "Right") throw new Error("성공해야 한다");
    expect(result.right.beforeOpening?.rows).toHaveLength(1);
    expect(result.right.beforeOpening?.rows[0]?.beforePass).toBeUndefined();
    expect(asked).toEqual([]);
  });
});

describe("계정 단위 공고 장부", () => {
  test("남의 사업장을 고르면 사실을 읽기 전에 403이다", async () => {
    const { reads, run } = harness({});
    const result = await run({ businessIds: [3n, 99n] });
    expect(result._tag).toBe("Left");
    if (result._tag === "Left") expect(result.left).toBeInstanceOf(RegisteredBusinessForbidden);
    expect(reads).toEqual([]);
  });

  test("쪽 키와 다시 읽을 id를 함께 보내거나 쪽 키의 줄이 없으면 입력 오류다", async () => {
    const { run } = harness({ roster: [fact(8101n, 7701n)] });
    const both = await run({ cursor: { auctionAttemptId: 8101n, registeredBusinessId: 3n }, ids: [8101n] });
    const missing = await run({ cursor: { auctionAttemptId: 9999n, registeredBusinessId: 3n } });
    for (const result of [both, missing]) {
      expect(result._tag).toBe("Left");
      if (result._tag === "Left") expect(result.left).toBeInstanceOf(MyAuctionLedgerQueryInvalid);
    }
  });

  test("명단 줄과 확장 관측 줄을 합치고 같은 공고·사업장은 명단 줄 하나만 남긴다", async () => {
    const { run } = harness({
      businesses: [business(3n, 7701n), business(5n, null)],
      roster: [fact(8101n, 7701n)],
      observed: [
        // 명단 줄이 이미 있는 (8101, 3)은 관측 줄을 버린다.
        { registeredBusinessId: 3n, round: round(8101n) },
        // 명단이 아직 없는 회차는 명단 대기다.
        { registeredBusinessId: 3n, round: round(8102n, { rosterObserved: false, openedAt: Temporal.Instant.from("2026-11-06T05:00:00Z") }) },
        // 업체로 이어지지 않은 사업장도 관측 줄은 있다.
        { registeredBusinessId: 5n, round: round(8103n, { openedAt: Temporal.Instant.from("2026-11-04T05:00:00Z") }) },
      ],
    });
    const result = await run();
    if (result._tag !== "Right") throw new Error("장부 읽기가 실패했다");
    const ledger = result.right;
    expect(ledger.rows.map((row) => [row.auctionAttemptId, row.registeredBusinessId, row.result])).toEqual([
      [8102n, 3n, "roster-pending"],
      [8101n, 3n, "won"],
      [8103n, 5n, "unknown"],
    ]);
    expect(ledger.summary).toEqual({ total: 3, won: 1, aboveFloor: 0, belowFloor: 0, failed: 0, unknown: 1, rosterPending: 1 });
    expect(ledger.businesses).toEqual([{ registeredBusinessId: 3n, linked: true }, { registeredBusinessId: 5n, linked: false }]);
    // 달 칩도 같은 합치기 규칙으로 센다 — 11월은 세 줄이다.
    expect(ledger.months.find((chip) => chip.month === "2026-11")?.count).toBe(3);
    expect(ledger.months).toHaveLength(12);
  });

  test("결과 칩은 쪽만 거르고 요약 건수는 찾기 뒤 전체를 센다", async () => {
    const { run } = harness({
      roster: [
        fact(8101n, 7701n),
        fact(8102n, 7701n, { ownLowestRate: observedBidRate("89.000"), ownLowestValidRate: null, lowestValidRate: observedBidRate("90.500"), title: "수산물" }),
      ],
    });
    const filtered = await run({ result: "below-floor" });
    if (filtered._tag !== "Right") throw new Error("장부 읽기가 실패했다");
    expect(filtered.right.rows.map((row) => row.auctionAttemptId)).toEqual([8102n]);
    expect(filtered.right.summary.total).toBe(2);
    const searched = await run({ searchText: "수산" });
    if (searched._tag !== "Right") throw new Error("장부 읽기가 실패했다");
    expect(searched.right.summary.total).toBe(1);
  });

  test("한 쪽은 개찰 늦은 순 100줄이고 쪽 키 다음 줄부터 이어 읽는다", async () => {
    const opened = (index: number) => Temporal.Instant.from("2026-11-01T00:00:00Z").add({ hours: index });
    const roster = Array.from({ length: MY_AUCTION_LEDGER_PAGE_SIZE + 5 }, (_row, index) => fact(BigInt(9000 + index), 7701n, { openedAt: opened(index) }));
    const { run } = harness({ roster });
    const first = await run();
    if (first._tag !== "Right") throw new Error("장부 읽기가 실패했다");
    expect(first.right.rows).toHaveLength(MY_AUCTION_LEDGER_PAGE_SIZE);
    expect(first.right.rows[0]?.auctionAttemptId).toBe(9104n);
    expect(first.right.nextCursor).toEqual({ auctionAttemptId: 9005n, registeredBusinessId: 3n });
    const second = await run({ cursor: first.right.nextCursor });
    if (second._tag !== "Right") throw new Error("장부 읽기가 실패했다");
    expect(second.right.rows.map((row) => row.auctionAttemptId)).toEqual([9004n, 9003n, 9002n, 9001n, 9000n]);
    expect(second.right.nextCursor).toBeNull();
  });
});

describe("계정 단위 장부의 개찰 전 줄(#1113)", () => {
  const at = (text: string) => Temporal.Instant.from(text);
  const observed: readonly ObservedLedgerRoundRecord[] = [
    // 이미 개찰했고 명단을 기다리는 회차는 장부 줄(명단 대기)이다.
    { registeredBusinessId: 3n, round: round(8201n, { rosterObserved: false, openedAt: at("2026-11-20T02:00:00Z") }) },
    // 지금 뒤 회차는 개찰 전 줄이다. 가까운 순으로 선다.
    { registeredBusinessId: 3n, round: round(8203n, { rosterObserved: false, openedAt: at("2026-11-25T02:00:00Z"), title: "수산물" }) },
    { registeredBusinessId: 3n, round: round(8202n, { rosterObserved: false, openedAt: at("2026-11-20T04:00:00Z") }) },
    // 다음 달 회차는 이번 달 개찰 전 줄이 아니다.
    { registeredBusinessId: 3n, round: round(8204n, { rosterObserved: false, openedAt: at("2026-12-01T02:00:00Z") }) },
  ];

  test("묻지 않으면 개찰 전 줄을 읽지도 싣지도 않고 장부는 그대로다", async () => {
    const { run, reads } = harness({ observed });
    const result = await run();
    if (result._tag !== "Right") throw new Error("장부 읽기가 실패했다");
    expect(result.right.beforeOpening).toBeNull();
    expect(result.right.rows.map((row) => row.auctionAttemptId)).toEqual([8201n]);
    expect(reads.filter((read) => read === "observed")).toHaveLength(1);
  });

  test("물으면 지금부터 달 끝까지의 관측 회차를 개찰 가까운 순으로 싣고 결과 칩 건수에는 넣지 않는다", async () => {
    const { run } = harness({ observed });
    const result = await run({ includeBeforeOpening: true });
    if (result._tag !== "Right") throw new Error("장부 읽기가 실패했다");
    expect(result.right.rows.map((row) => row.auctionAttemptId)).toEqual([8201n]);
    expect(result.right.summary.total).toBe(1);
    expect(result.right.beforeOpening?.total).toBe(2);
    expect(result.right.beforeOpening?.rows.map((row) => row.auctionAttemptId)).toEqual([8202n, 8203n]);
    // 개찰 전 줄은 결과 말이 없다 — 결과 union과 섞지 않는다.
    expect(result.right.beforeOpening?.rows.some((row) => "result" in row)).toBe(false);
  });

  test("개찰 전 줄도 찾기 조건을 따르고, 지난달·쪽 키 요청에는 비거나 싣지 않는다", async () => {
    const { run } = harness({ observed });
    const searched = await run({ includeBeforeOpening: true, searchText: "수산" });
    if (searched._tag !== "Right") throw new Error("장부 읽기가 실패했다");
    expect(searched.right.beforeOpening?.rows.map((row) => row.auctionAttemptId)).toEqual([8203n]);
    const past = await run({ includeBeforeOpening: true, month: kstMonth("2026-10") });
    if (past._tag !== "Right") throw new Error("장부 읽기가 실패했다");
    expect(past.right.beforeOpening).toEqual({ total: 0, rows: [] });
    const reread = await run({ includeBeforeOpening: true, ids: [8201n] });
    if (reread._tag !== "Right") throw new Error("장부 읽기가 실패했다");
    expect(reread.right.beforeOpening).toBeNull();
  });
});

describe("결과 머리 개표판의 하루(#1143)", () => {
  const at = (text: string) => Temporal.Instant.from(text);
  // 지금은 2026-11-20 12:00 KST다.
  const observed: readonly ObservedLedgerRoundRecord[] = [
    { registeredBusinessId: 3n, round: round(8301n, { rosterObserved: false, openedAt: at("2026-11-20T01:00:00Z") }) },
    { registeredBusinessId: 3n, round: round(8302n, { rosterObserved: false, openedAt: at("2026-11-20T05:00:00Z") }) },
    { registeredBusinessId: 3n, round: round(8303n, { rosterObserved: false, openedAt: at("2026-11-21T02:00:00Z") }) },
  ];
  const roster = [
    fact(8401n, 7701n, { openedAt: at("2026-11-19T02:00:00Z"), awardDecision: null }),
    // KST 11월 20일 08:30은 UTC로 19일이다 — 날은 KST로 묶는다.
    fact(8402n, 7701n, { openedAt: at("2026-11-19T23:30:00Z") }),
  ];

  test("오늘 열렸거나 열릴 줄이 있으면 오늘이고, 결과 칩과 같은 결과 말과 개찰 전 표지를 이른 순으로 싣는다", async () => {
    const { run } = harness({ observed, roster });
    const result = await run({ includeOpeningDay: true, result: "won" });
    if (result._tag !== "Right") throw new Error("장부 읽기가 실패했다");
    const day = result.right.openingDay;
    if (day === "not-asked" || day === null) throw new Error("개표판이 없다");
    expect(day).toMatchObject({ day: "2026-11-20", today: true, total: 3 });
    expect(day.rows.map((row) => [row.auctionAttemptId, row.state.kind])).toEqual([[8402n, "opened"], [8301n, "opened"], [8302n, "before-opening"]]);
    expect(day.rows[1]?.state).toEqual({ kind: "opened", result: "roster-pending" });
    // 개표판만 물으면 개찰 전 줄 칸은 싣지 않는다.
    expect(result.right.beforeOpening).toBeNull();
  });

  test("지난달은 그 달 마지막 개찰 날이고, 줄이 없으면 null, 묻지 않거나 쪽 키 요청이면 싣지 않는다", async () => {
    const { run } = harness({ roster: [fact(8501n, 7701n, { openedAt: at("2026-10-28T02:00:00Z") }), fact(8502n, 7701n, { openedAt: at("2026-10-14T02:00:00Z") })] });
    const past = await run({ includeOpeningDay: true, month: kstMonth("2026-10") });
    if (past._tag !== "Right") throw new Error("장부 읽기가 실패했다");
    expect(past.right.openingDay).toMatchObject({ day: "2026-10-28", today: false, total: 1 });
    const empty = await harness({}).run({ includeOpeningDay: true });
    if (empty._tag !== "Right") throw new Error("장부 읽기가 실패했다");
    expect(empty.right.openingDay).toBeNull();
    const plain = await run();
    if (plain._tag !== "Right") throw new Error("장부 읽기가 실패했다");
    expect(plain.right.openingDay).toBe("not-asked");
    const reread = await run({ includeOpeningDay: true, ids: [8501n] });
    if (reread._tag !== "Right") throw new Error("장부 읽기가 실패했다");
    expect(reread.right.openingDay).toBe("not-asked");
  });
});

describe("계정 단위 장부의 하루와 낙찰 업체 id(#1242)", () => {
  const at = (instant: string) => ({ openedAt: Temporal.Instant.from(instant) });
  const roster = [
    // 11-05 14:00 KST, 11-05 01:00 KST, 11-04 23:59 KST다. KST 하루로 잘라야 둘만 11월 5일이다.
    fact(8101n, 7701n, { ...at("2026-11-05T05:00:00Z"), winnerParty: { supplierPartyId: 7701n, label: "가나푸드" } }),
    fact(8104n, 7701n, at("2026-11-04T16:00:00Z")),
    fact(8105n, 7701n, at("2026-11-04T14:59:00Z")),
  ];

  test("하루를 고르면 그 KST 하루의 줄과 결과 칩 건수만 내고 달 칩은 그대로다", async () => {
    const { run } = harness({ roster });
    const result = await run({ month: null, day: kstDate("2026-11-05") });
    if (result._tag !== "Right") throw new Error("장부 읽기가 실패했다");

    expect(result.right.month).toBe(kstMonth("2026-11"));
    expect(result.right.rows.map((row) => row.auctionAttemptId)).toEqual([8101n, 8104n]);
    expect(result.right.summary.total).toBe(2);
    expect(result.right.months.find((chip) => chip.month === "2026-11")?.count).toBe(3);
    const wholeMonth = await run();
    expect(wholeMonth._tag === "Right" && wholeMonth.right.rows).toHaveLength(3);
  });

  test("낙찰 업체 id는 include=winner-party를 물은 응답에만 싣고 묻지 않으면 이름만이다", async () => {
    const { run } = harness({ roster });
    const result = await run({ day: kstDate("2026-11-05") });
    if (result._tag !== "Right") throw new Error("장부 읽기가 실패했다");

    const asked = myAuctionLedgerV1ResponseSchema.parse(toMyAuctionLedgerResponse(result.right, { winnerParty: true }));
    expect(asked.rows.find((row) => row.auctionId === "8101")?.winner).toEqual({ name: "가나푸드", supplierPartyId: "7701" });
    const plain = myAuctionLedgerV1ResponseSchema.parse(toMyAuctionLedgerResponse(result.right));
    expect(plain.rows.find((row) => row.auctionId === "8101")?.winner).toEqual({ name: "가나푸드" });
  });

  test("줄의 품목은 include=item을 물은 응답에만 싣고, 원천이 품목을 적지 않았으면 null이다", async () => {
    const { run } = harness({ roster: [
      fact(8101n, 7701n, { ...at("2026-11-05T05:00:00Z"), itemLabel: "육류" }),
      fact(8102n, 7701n, { ...at("2026-11-05T06:00:00Z"), itemLabel: null }),
    ] });
    const result = await run({ day: kstDate("2026-11-05") });
    if (result._tag !== "Right") throw new Error("장부 읽기가 실패했다");

    const asked = myAuctionLedgerV1ResponseSchema.parse(toMyAuctionLedgerResponse(result.right, { item: true }));
    expect(new Map(asked.rows.map((row) => [row.auctionId, row.itemLabel]))).toEqual(new Map([["8101", "육류"], ["8102", null]]));
    const plain = myAuctionLedgerV1ResponseSchema.parse(toMyAuctionLedgerResponse(result.right));
    // 묻지 않은 응답의 줄은 배포된 화면이 받던 칸 그대로다. 그 화면은 모르는 칸을 받으면 응답을 거절한다. 두 응답을 서로 견주기만 하면 둘 다 바뀐 것을
    // 놓치므로 손으로 적는다.
    expect(plain.rows.map((row) => Object.keys(row).sort())).toEqual(Array.from({ length: 2 }, () => [
      "auctionId", "baseAmount", "bidderCount", "businessId", "displayBidNo", "eatbid", "floor", "floorRate",
      "openedAt", "openedMonth", "organization", "outcome", "own", "result", "title", "winner",
    ]));
    const before = { ...asked, rows: asked.rows.map(({ itemLabel: _itemLabel, ...row }) => row) };
    expect(JSON.stringify(plain)).toBe(JSON.stringify(before));
  });
});

describe("계정 단위 장부의 바뀐 줄", () => {
  test("업체 열쇠는 그 업체에 이어진 사업장마다 펴고 관측 열쇠는 고른 사업장만 남긴다", async () => {
    const arrivedAt = Temporal.Instant.from("2026-11-20T01:00:00Z");
    const { runArrivals } = harness({
      businesses: [business(3n, 7701n), business(4n, 7701n), business(5n, null)],
      arrivals: {
        kind: "rows",
        throughBuildId: 602n,
        keys: [
          { key: { source: "roster", auctionAttemptId: 8101n, supplierPartyId: 7701n }, arrivedAt },
          { key: { source: "observation", auctionAttemptId: 8102n, registeredBusinessId: 5n }, arrivedAt: null },
        ],
      },
    });
    const all = await runArrivals();
    expect(all).toMatchObject({ kind: "rows", throughBuildId: 602n });
    if (all.kind !== "rows") throw new Error("바뀐 줄이 아니다");
    expect(all.keys.map((key) => [key.auctionAttemptId, key.registeredBusinessId])).toEqual([[8101n, 3n], [8101n, 4n], [8102n, 5n]]);
    const one = await runArrivals([3n]);
    if (one.kind !== "rows") throw new Error("바뀐 줄이 아니다");
    expect(one.keys.map((key) => [key.auctionAttemptId, key.registeredBusinessId])).toEqual([[8101n, 3n]]);
  });

  test("비교할 build가 없거나 너무 많으면 다시 읽기다", async () => {
    for (const arrivals of [{ kind: "unknown-build" }, { kind: "too-many" }] as const) {
      const { runArrivals } = harness({ arrivals });
      expect((await runArrivals()).kind).toBe("reload");
    }
  });
});
