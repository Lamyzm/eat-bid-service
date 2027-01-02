import { describe, expect, test } from "bun:test";
import { baseRelativeBidRate, bidRate, canonicalDecimal, fixedClock, krw, observedBidRate, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { createUnitOfWork } from "../../../platform/database/unit-of-work";
import { kstMonth, type KstMonth } from "../domain/kst-month";
import { MARKET_POSITION_PICK } from "../domain/market-position-pick-table";
import type { AuctionLedgerFactRecord, AuctionLedgerReader } from "./auction-ledger-reader";
import { DecideMarketPick, marketPickWindowOf, type MarketPickDecision } from "./decide-market-pick";
import { AuctionLedgerWindowInvalid } from "./get-auction-ledger";
import { GetOperatorFirmLedger } from "./get-operator-firm-ledger";
import type { LearnedPickLookup, LearnedPickReader } from "./learned-pick-reader";
import type { MarketRoundQuery } from "./market-round-reader";
import type { OperatorFirmReader, OperatorFirmRecord } from "./operator-firm-reader";
import { OperatorFirmNotFound } from "./operator-firms";
import { marketRoundsOf } from "../../../../fixtures/per-firm-readers";
import { valueReads } from "../../../../fixtures/value-reads.fixture";

const NOW = Temporal.Instant.from("2026-12-08T03:00:00Z");
const FIRM: OperatorFirmRecord = { supplierPartyId: 7701n, supplierLabel: "물금유통", businessNumber: "9000000016" };

function fact(auctionAttemptId: bigint, overrides: Partial<AuctionLedgerFactRecord> = {}): AuctionLedgerFactRecord {
  return {
    auctionAttemptId,
    supplierPartyId: FIRM.supplierPartyId,
    openedAt: Temporal.Instant.from("2026-11-05T05:00:00Z"),
    organizationId: 41n,
    organizationLabel: "남산초",
    displayBidNo: null,
    title: null,
    baseAmount: krw(canonicalDecimal("1000000.00", 2)),
    plannedAmount: krw(canonicalDecimal("1000000.00", 2)),
    floorRate: bidRate(canonicalDecimal("90.000", 3)),
    rosterObserved: true,
    bidderCount: 3,
    lowestValidRate: observedBidRate("90.002"),
    lowestValidAmount: null,
    ownBidCount: 1,
    ownLowestRate: observedBidRate("90.100"),
    ownLowestAmount: null,
    ownLowestValidRate: observedBidRate("90.100"),
    validSupplierCount: 2,
    soloBid: "not-allowed",
    awardDecision: null,
    ...overrides,
  };
}

const MODEL = {
  modelBuildId: 9n,
  sha256: "a".repeat(64),
  trainedBy: "operational" as const,
  codeVersion: "learned-pick-1",
  openedMonth: kstMonth("2026-11"),
  trainingFromMonth: kstMonth("2025-11"),
  trainingThroughMonth: kstMonth("2026-10"),
  validationMonth: kstMonth("2026-10"),
  validationRatioToB0: canonicalDecimal("1.10", 2),
};

function picked(month: KstMonth, multiple: string): MarketPickDecision {
  const pick = { multiples: [multiple], inSampleExpectedWins: 1 };
  return {
    kind: "picked",
    method: MARKET_POSITION_PICK,
    window: marketPickWindowOf(month),
    pick,
    single: pick,
    spares: [],
    marketRounds: 120,
    linkedBusinesses: 1,
  };
}

function harness(options: {
  readonly firm?: OperatorFirmRecord | null;
  readonly facts?: readonly AuctionLedgerFactRecord[];
  readonly learned?: ReadonlyMap<bigint, LearnedPickLookup>;
  readonly decide?: (month: KstMonth) => MarketPickDecision;
  /** 주면 가짜 결정 대신 진짜 DecideMarketPick이 이 시장 회차 조회를 거친다. */
  readonly marketQueries?: MarketRoundQuery[];
}) {
  const calls = { factReads: 0, learned: [] as bigint[][], decided: [] as string[] };
  const firms: OperatorFirmReader = {
    search: async () => [],
    read: async () => null,
    identify: async (supplierPartyId) => {
      const firm = options.firm === undefined ? FIRM : options.firm;
      return firm?.supplierPartyId === supplierPartyId ? firm : null;
    },
  };
  const reader: AuctionLedgerReader = {
    roundSummaryBasis: async () => ({ buildId: 601n, publicationsAfterBuild: 0, resultsThrough: null }),
    findBySupplier: async () => {
      calls.factReads += 1;
      return options.facts ?? [];
    },
    findByOrganization: async () => [],
    organizationExists: async () => true,
    findCodeReferences: async () => new Map(),
    listPassPeriods: async () => {
      throw new Error("운영자 장부는 이용권 기간을 읽지 않는다");
    },
  };
  const learned: LearnedPickReader = {
    read: async (input) => {
      calls.learned.push([...input.auctionAttemptIds]);
      return {
        valueBuild: { buildId: 712n, computedAt: Temporal.Instant.from("2026-10-31T12:10:00Z") },
        byAuction: options.learned ?? new Map(),
      };
    },
  };
  const decide = async (input: { readonly month?: KstMonth }) => {
    const month = input.month ?? kstMonth("2026-12");
    calls.decided.push(month);
    return options.decide?.(month) ?? {
      kind: "not-applicable" as const,
      method: MARKET_POSITION_PICK,
      window: marketPickWindowOf(month),
      reasons: ["market-rounds-below-minimum" as const],
      marketRounds: 12,
    };
  };
  const snapshot = createUnitOfWork({ transaction: (work) => work({} as never) });
  const queries = options.marketQueries;
  const real = queries === undefined
    ? null
    : new DecideMarketPick(
      snapshot,
      { list: async () => { throw new Error("업체 하나를 주면 등록 사업자를 읽지 않는다"); } } as never,
      marketRoundsOf({ findRounds: async (_snapshot, query) => { queries.push(query); return []; } }),
      fixedClock(NOW),
      valueReads(),
    );
  const useCase = new GetOperatorFirmLedger(snapshot, firms, reader, learned, real ?? { decide }, fixedClock(NOW));
  const run = (input: { readonly supplierPartyId?: bigint; readonly fromMonth?: string; readonly throughMonth?: string; readonly skipFormula?: boolean } = {}) =>
    Effect.runPromise(Effect.match(useCase.execute({
      supplierPartyId: input.supplierPartyId ?? FIRM.supplierPartyId,
      fromMonth: kstMonth(input.fromMonth ?? "2026-10"),
      throughMonth: kstMonth(input.throughMonth ?? "2026-12"),
      skipFormula: input.skipFormula,
    }), {
      onFailure: (left) => ({ _tag: "Left" as const, left }),
      onSuccess: (right) => ({ _tag: "Right" as const, right }),
    }));
  return { calls, run };
}

describe("운영자 업체 장부 use case", () => {
  test("학습 값이 있는 공고는 학습 값을, 없는 공고는 그 개찰 달 기준 계산식 값을 싣는다", async () => {
    const { calls, run } = harness({
      facts: [fact(1n), fact(2n, { openedAt: Temporal.Instant.from("2026-10-14T05:00:00Z") })],
      learned: new Map([[1n, { kind: "value", multipleTenThousandths: 9950, memoryRounds: 40, model: MODEL } as const]]),
      decide: (month) => picked(month, "0.9900"),
    });
    const result = await run();
    expect(result._tag).toBe("Right");
    if (result._tag !== "Right") return;
    const [learnedRow, formulaRow] = result.right.rows;
    // 하한율 90 × 0.9950 = 기초금액 대비 89.5500%
    expect(learnedRow?.eatbid).toEqual({
      state: "value",
      kind: "learned",
      value: { rate: baseRelativeBidRate(canonicalDecimal("89.5500", 4)), amount: krw(canonicalDecimal("895500.00", 2)) },
      version: "aaaaaaaaaaaa",
    });
    expect(formulaRow?.eatbid).toEqual({
      state: "value",
      kind: "formula",
      value: { rate: baseRelativeBidRate(canonicalDecimal("89.1000", 4)), amount: krw(canonicalDecimal("891000.00", 2)) },
      version: MARKET_POSITION_PICK.version,
    });
    // 계산식은 학습 값이 없는 공고의 개찰 달만 고른다 — 그 달 앞 창이라 결과를 본 뒤의 값이 아니다.
    expect(calls.decided).toEqual(["2026-10"]);
    expect(result.right.learnedValueBuild?.buildId).toBe(712n);
    expect(result.right.firm).toEqual(FIRM);
  });

  test("계산식 값은 그 공고 개찰 달 앞의 자료로만 고르고 개찰 뒤 자료를 읽지 않는다", async () => {
    const queries: MarketRoundQuery[] = [];
    const facts = [
      fact(1n, { openedAt: Temporal.Instant.from("2026-10-31T14:30:00Z") }),
      fact(2n, { openedAt: Temporal.Instant.from("2026-11-01T00:10:00Z") }),
    ];
    const { run } = harness({ facts, marketQueries: queries });
    expect((await run())._tag).toBe("Right");
    expect(queries).toHaveLength(2);
    // 시장 창의 끝은 그 공고가 열린 KST 달의 첫 시각이다. 공고 자신과 그 뒤의 개찰은 하나도 들어가지 않는다.
    for (const [index, query] of queries.entries()) {
      const openedAt = facts[index]?.openedAt;
      if (openedAt === undefined) throw new Error("공고마다 시장을 한 번 묻는다");
      expect(Temporal.Instant.compare(query.openedBefore, openedAt)).toBeLessThanOrEqual(0);
      expect(query.supplierPartyIds).toEqual([FIRM.supplierPartyId]);
    }
    // 10-31 14:30Z는 KST 10월 31일 23:30이라 10월 공고, 11-01 00:10Z는 11월 공고다. 창은 각 달의 KST 첫 시각에서 끊긴다.
    expect(queries.map((query) => query.openedBefore.toString())).toEqual(["2026-09-30T15:00:00Z", "2026-10-31T15:00:00Z"]);
  });

  test("계산식 값을 빼 달라고 하면 맞춤을 고르지 않고, 학습 값은 그대로 싣는다", async () => {
    const { calls, run } = harness({
      facts: [fact(1n), fact(2n, { openedAt: Temporal.Instant.from("2026-10-14T05:00:00Z") })],
      learned: new Map([[1n, { kind: "value", multipleTenThousandths: 9950, memoryRounds: 40, model: MODEL } as const]]),
      decide: (month) => picked(month, "0.9900"),
    });
    const result = await run({ skipFormula: true });
    expect(result._tag).toBe("Right");
    if (result._tag !== "Right") return;
    expect(calls.decided).toEqual([]);
    expect(result.right.rows.map((row) => row.eatbid.state === "value" ? row.eatbid.kind : row.eatbid.reason)).toEqual(["learned", "not-computed"]);
  });

  test("하한율 90이 아니거나 시장 공고가 모자라면 계산 전으로 둔다", async () => {
    const { calls, run } = harness({
      facts: [fact(1n, { floorRate: bidRate(canonicalDecimal("88.000", 3)) }), fact(2n)],
    });
    const result = await run();
    expect(result._tag === "Right" && result.right.rows.map((row) => row.eatbid)).toEqual([
      { state: "none", reason: "not-computed" },
      { state: "none", reason: "not-computed" },
    ]);
    // 88% 공고는 값을 묻지도 않는다.
    expect(calls.learned).toEqual([[2n]]);
    expect(result._tag === "Right" && result.right.learnedValueBuild).toBeNull();
  });

  test("줄 사실(결과·넣은 값)은 사장님 장부와 같은 규칙으로 만든다", async () => {
    const { run } = harness({ facts: [fact(1n, { ownLowestRate: observedBidRate("90.002"), ownLowestValidRate: observedBidRate("90.002") })] });
    const result = await run();
    expect(result._tag === "Right" && result.right.rows[0]?.own).toEqual({
      value: { rate: baseRelativeBidRate(canonicalDecimal("90.0020", 4)), amount: krw(canonicalDecimal("900020.00", 2)) },
      belowFloor: false,
      won: true,
    });
    expect(result._tag === "Right" && result.right.rows[0]?.outcome.state).toBe("awarded");
  });

  test("없는 업체는 사실을 읽기 전에 없음으로 닫는다", async () => {
    const { calls, run } = harness({ firm: null });
    const result = await run();
    expect(result._tag === "Left" && result.left instanceof OperatorFirmNotFound).toBe(true);
    expect(calls.factReads).toBe(0);
  });

  test("창이 뒤집혔거나 12달을 넘으면 입력 오류다", async () => {
    const { run } = harness({});
    const reversed = await run({ fromMonth: "2026-12", throughMonth: "2026-10" });
    const tooLong = await run({ fromMonth: "2025-12", throughMonth: "2026-12" });
    expect(reversed._tag === "Left" && reversed.left instanceof AuctionLedgerWindowInvalid).toBe(true);
    expect(tooLong._tag === "Left" && tooLong.left instanceof AuctionLedgerWindowInvalid).toBe(true);
  });
});
