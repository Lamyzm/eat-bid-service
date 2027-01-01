import { describe, expect, test } from "bun:test";
import { baseRelativeBidRate, bidRate, canonicalDecimal, fixedClock, krw, Temporal } from "@eatbid/domain";

import { createUnitOfWork } from "../../../platform/database/unit-of-work";
import type { RegisteredBusinessRecord } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { MARKET_PICK_FIXTURE } from "../domain/__fixtures__/market-position-pick";
import { kstMonth } from "../domain/kst-month";
import { floorRelativeRatio, type MarketRound } from "../domain/market-position-pick";
import { DecideLearnedPick, decisionForBusiness, learnedPickFor, type LearnedPickDecision, type LearnedPickScope } from "./decide-learned-pick";
import { DecideMarketPick } from "./decide-market-pick";
import type { LearnedPickLookup, LearnedPickModelRecord, LearnedPickReader, LearnedPickValues } from "./learned-pick-reader";
import type { MarketRoundReader } from "./market-round-reader";
import { accountLearnedFirm } from "../../../../fixtures/learned-firm.fixture";
import { marketRoundsOf, learnedReaderOf } from "../../../../fixtures/per-firm-readers";
import { valueReads } from "../../../../fixtures/value-reads.fixture";

const HAEDEUL = 8001n;
const YEOUBI = 101n;
const month = kstMonth("2026-12");

const rounds: MarketRound[] = [0, 1, 2].flatMap(() => MARKET_PICK_FIXTURE.rounds.map((ratios) => ({
  competitorRatios: ratios.map((ratio) => floorRelativeRatio(canonicalDecimal(ratio, 8))),
})));

const model: LearnedPickModelRecord = {
  modelBuildId: 77n,
  sha256: "0123456789abcdef".repeat(4),
  trainedBy: "research-freeze",
  codeVersion: "learned-pick-2026.12.0",
  openedMonth: kstMonth("2026-12"),
  trainingFromMonth: kstMonth("2023-11"),
  trainingThroughMonth: kstMonth("2026-10"),
  validationMonth: kstMonth("2026-11"),
  validationRatioToB0: canonicalDecimal("1.065600", 6),
};

const linked = (supplierPartyId: bigint): RegisteredBusinessRecord => ({
  registeredBusinessId: supplierPartyId,
  businessNumber: "1234567890",
  registeredAt: Temporal.Instant.from("2026-10-10T02:25:00Z"),
  supplier: { kind: "linked", supplierPartyId },
  location: null,
});

const ninety = { baseAmount: krw(canonicalDecimal("10000000.00", 2)), floorRate: bidRate(canonicalDecimal("90.000", 3)) };

function values(entries: readonly (readonly [bigint, LearnedPickLookup])[]): LearnedPickValues {
  return {
    valueBuild: { buildId: 900n, computedAt: Temporal.Instant.from("2026-12-05T18:10:00Z") },
    byAuction: new Map(entries),
  };
}

const learnedValue = (multipleTenThousandths: number): LearnedPickLookup =>
  ({ kind: "value", multipleTenThousandths, memoryRounds: 412, model });

function harness(options: {
  /** 참이면 등록·번호 연결을 읽는 순간 실패한다. */
  readonly unreadable?: boolean;
  /** 계정의 등록 사업장이다. 등록 순이다. */
  readonly businesses?: readonly RegisteredBusinessRecord[];
  /** 값 표 읽기 결과다. "unreadable"이면 읽는 순간 실패한다. */
  readonly values?: LearnedPickValues | "unreadable";
  readonly market?: Pick<MarketRoundReader, "findRounds">;
  /** 값 표에 물은 업체와 공고를 모은다. */
  readonly asked?: { supplierPartyId: bigint; auctionAttemptIds: readonly bigint[] }[];
  /** 맞춤 시장에 물은 업체 묶음을 모은다. */
  readonly markets?: (readonly bigint[])[];
  /** 업체 묶음 읽기(값 표·맞춤 시장)를 부른 차례를 모은다. */
  readonly batches?: string[];
}) {
  const clock = fixedClock(Temporal.Instant.from("2026-12-06T01:00:00Z"));
  const snapshot = createUnitOfWork({ transaction: (work) => work({ execute: async () => [] }) });
  const businesses: RegisteredBusinessReader = {
    find: async () => ({ kind: "not-found" }),
    list: async () => options.businesses ?? [linked(HAEDEUL), linked(YEOUBI)],
  };
  const accounts = accountLearnedFirm({
    businesses: options.businesses ?? [linked(HAEDEUL), linked(YEOUBI)],
    unreadable: options.unreadable,
  });
  const reader: LearnedPickReader = {
    read: async (input) => {
      options.asked?.push(input);
      if (options.values === "unreadable") throw new Error("mart 표에 닿지 못했다");
      return options.values ?? values([]);
    },
  };
  const baseMarket = options.market ?? { findRounds: async () => rounds };
  const market: Pick<MarketRoundReader, "findRounds"> = {
    findRounds: async (transaction, query) => {
      options.markets?.push(query.supplierPartyIds);
      return await baseMarket.findRounds(transaction, query);
    },
  };
  const perFirmMarket = marketRoundsOf(market);
  const perFirmValues = learnedReaderOf(reader);
  const decideMarketPick = new DecideMarketPick(snapshot, businesses, {
    ...perFirmMarket,
    findRoundsByFirm: (transaction, query) => { options.batches?.push("market"); return perFirmMarket.findRoundsByFirm(transaction, query); },
  }, clock, valueReads());
  return new DecideLearnedPick(snapshot, accounts, {
    ...perFirmValues,
    readFirms: (input) => { options.batches?.push("values"); return perFirmValues.readFirms(input); },
  }, decideMarketPick, valueReads());
}

const workspace: LearnedPickScope = { kind: "workspace", workspaceId: 4n };

const SOLHYANG = 102n;

async function decide(subject: DecideLearnedPick, scope = workspace, auctionAttemptIds: readonly bigint[] = [1n]) {
  return await subject.decide({ scope, month, auctionAttemptIds });
}

function on(decision: LearnedPickDecision): Extract<LearnedPickDecision, { kind: "on" }> {
  if (decision.kind !== "on") throw new Error("학습 맞춤이 켜진 결정이어야 한다");
  return decision;
}

describe("학습 맞춤 결정", () => {
  test("업체로 이어진 사업장이 없는 계정은 off이고 값 표도 맞춤 시장도 읽지 않는다", async () => {
    const asked: { supplierPartyId: bigint; auctionAttemptIds: readonly bigint[] }[] = [];
    const markets: (readonly bigint[])[] = [];
    const decision = await decide(harness({ businesses: [], asked, markets }));
    expect(decision).toEqual({ kind: "off" });
    expect(asked).toHaveLength(0);
    expect(markets).toHaveLength(0);
    expect(learnedPickFor(decision, { auctionAttemptId: 1n, ...ninety })).toBeNull();
  });

  test("등록·번호 연결을 읽지 못하면 꺼짐으로 삼키지 않고 실패를 올린다", async () => {
    // 꺼짐으로 삼키면 값을 받던 업체가 아무 표시 없이 값을 잃는다.
    const failure = await decide(harness({ unreadable: true })).then(() => null, (error: unknown) => error);
    expect(failure).toBeInstanceOf(Error);
  });

  test("K2 값이 있으면 저장한 배수와 지금 기초금액·하한율로 금액을 만들고 모형 근거를 단다", async () => {
    const asked: { supplierPartyId: bigint; auctionAttemptIds: readonly bigint[] }[] = [];
    const decision = await decide(harness({ values: values([[1n, learnedValue(9956)]]), asked }), workspace, [1n, 2n]);
    expect(asked).toEqual([{ supplierPartyId: HAEDEUL, auctionAttemptIds: [1n, 2n] }]);
    const cell = learnedPickFor(decision, { auctionAttemptId: 1n, ...ninety });
    expect(cell?.firm).toEqual({
      state: "learned",
      model,
      memoryRounds: 412,
      position: {
        amount: krw(canonicalDecimal("8960400.00", 2)),
        baseRelativeRate: baseRelativeBidRate(canonicalDecimal("89.6040", 4)),
      },
    });
  });

  test("값 줄이 없고 활성 모형이 있으면 값 없음으로 그 업체 혼자의 이번 달 맞춤 한 장으로 물러선다", async () => {
    const decision = on(await decide(harness({ values: values([[1n, { kind: "no-value", modelAvailable: true }]]) })));
    const cell = learnedPickFor(decision, { auctionAttemptId: 1n, ...ninety });
    if (cell?.firm.state !== "fallback") throw new Error("물러선 칸이어야 한다");
    expect(cell.firm.reason).toBe("no-value");
    if (decision.fallback.kind !== "picked") throw new Error("이번 달 맞춤이 골라져야 한다");
    // 업체 하나의 결정이라 한 장이다. 두 장의 1번을 내면 2번이 덮는 구간을 전제로 고른 자리를 혼자 쓰게 된다.
    expect(decision.fallback.linkedBusinesses).toBe(1);
    expect(cell.firm.marketRounds).toBe(rounds.length);
  });

  test("물은 공고가 값 표 응답에 없어도 값 없음으로 물러선다", async () => {
    const cell = learnedPickFor(await decide(harness({ values: values([]) })), { auctionAttemptId: 1n, ...ninety });
    expect(cell?.firm).toMatchObject({ state: "fallback", reason: "no-value" });
  });

  test("활성 모형이 없으면 모형 없음으로 물러선다", async () => {
    const decision = await decide(harness({ values: values([[1n, { kind: "no-value", modelAvailable: false }]]) }));
    expect(learnedPickFor(decision, { auctionAttemptId: 1n, ...ninety })?.firm).toMatchObject({ state: "fallback", reason: "model-missing" });
  });

  test("값이 쓴 개정본과 최신 개정본의 입력 열이 다르면 입력 바뀜으로 물러선다", async () => {
    const decision = await decide(harness({ values: values([[1n, { kind: "auction-inputs-changed" }]]) }));
    expect(learnedPickFor(decision, { auctionAttemptId: 1n, ...ninety })?.firm)
      .toMatchObject({ state: "fallback", reason: "auction-inputs-changed" });
  });

  test("값 줄이 없고 그 업체 혼자의 이번 달 맞춤도 기억이 모자라 못 고르면 값 없음과 맞춤을 못 고른 이유만 단다", async () => {
    const decision = await decide(harness({
      values: values([[1n, { kind: "no-value", modelAvailable: true }]]),
      market: { findRounds: async () => rounds.slice(0, 12) },
    }));
    expect(learnedPickFor(decision, { auctionAttemptId: 1n, ...ninety })?.firm).toEqual({
      state: "not-applicable",
      reason: "no-value",
      reasons: ["market-rounds-below-minimum"],
    });
  });

  test("값 표를 읽지 못하면 넣을 공고 전체를 잃지 않고 모든 줄이 읽기 실패로 물러선다", async () => {
    const decision = await decide(harness({ values: "unreadable" }), workspace, [1n, 2n]);
    expect(on(decision).values).toBeNull();
    for (const auctionAttemptId of [1n, 2n]) {
      expect(learnedPickFor(decision, { auctionAttemptId, ...ninety })?.firm)
        .toMatchObject({ state: "fallback", reason: "learned-data-unavailable" });
    }
  });

  test("하한율 88% 공고와 하한율 미관측 공고는 학습 맞춤 칸이 없다", async () => {
    const decision = await decide(harness({ values: values([[1n, learnedValue(9956)]]) }));
    const eightyEight = { ...ninety, floorRate: bidRate(canonicalDecimal("88.000", 3)) };
    expect(learnedPickFor(decision, { auctionAttemptId: 1n, ...eightyEight })).toBeNull();
    expect(learnedPickFor(decision, { auctionAttemptId: 1n, ...ninety, floorRate: null })).toBeNull();
  });

  test("계정이 등록한 사업장은 업체마다 자기 결정을 받고, 같은 업체를 두 번 등록해도 한 번만 묻는다(#827)", async () => {
    const asked: { supplierPartyId: bigint; auctionAttemptIds: readonly bigint[] }[] = [];
    const markets: (readonly bigint[])[] = [];
    const unlinked: RegisteredBusinessRecord = { ...linked(999n), registeredBusinessId: 55n, supplier: { kind: "unobserved" } };
    const valued = await harness({
      businesses: [linked(HAEDEUL), linked(YEOUBI), linked(SOLHYANG), linked(YEOUBI), unlinked],
      values: values([[1n, learnedValue(9956)]]),
      asked,
      markets,
    }).decideForWorkspace({ workspaceId: 4n, month, auctionAttemptIds: [1n], withModels: true });

    expect([...valued.firms.keys()]).toEqual([HAEDEUL, YEOUBI, SOLHYANG]);
    expect(asked.map((entry) => entry.supplierPartyId).sort()).toEqual([YEOUBI, SOLHYANG, HAEDEUL].sort());
    // 맞춤 시장은 업체 혼자의 기억이다. 계정의 다른 사업장을 묶지 않는다.
    expect(markets.map((parties) => [...parties]).sort()).toEqual([[HAEDEUL], [YEOUBI], [SOLHYANG]].sort());
    for (const party of [HAEDEUL, YEOUBI, SOLHYANG]) {
      const decision = on(decisionForBusiness(valued, { supplierPartyId: party }));
      expect(decision.supplierPartyId).toBe(party);
      expect(learnedPickFor(decision, { auctionAttemptId: 1n, ...ninety })?.firm.state).toBe("learned");
    }
    // 업체로 이어지지 않은 사업장은 학습 값이 없어 전국 규칙으로 간다.
    expect(valued.businesses.map((business) => business.supplierPartyId)).toEqual([HAEDEUL, YEOUBI, SOLHYANG, YEOUBI, null]);
    expect(decisionForBusiness(valued, { supplierPartyId: null })).toEqual({ kind: "off" });
  });

  test("계정의 업체가 몇 곳이든 값 표와 맞춤 시장을 요청마다 한 번씩만 묻고, 업체마다 따로 고른 것과 같은 결정을 낸다(#1046)", async () => {
    const batches: string[] = [];
    const firms = [HAEDEUL, YEOUBI, SOLHYANG];
    const shared = values([[1n, learnedValue(9956)]]);
    const valued = await harness({ businesses: firms.map(linked), values: shared, batches })
      .decideForWorkspace({ workspaceId: 4n, month, auctionAttemptIds: [1n], withModels: true });
    expect(batches.sort()).toEqual(["market", "values"]);
    for (const party of firms) {
      const alone = await decide(harness({ businesses: [], values: shared }), { kind: "firm", supplierPartyId: party });
      expect(decisionForBusiness(valued, { supplierPartyId: party })).toEqual(alone);
    }
  });

  test("같은 업체는 어느 계정에서 보든 같은 공고에 같은 값이다 — 계정의 다른 사업장이 값을 바꾸지 않는다(#827)", async () => {
    const shared = values([[1n, learnedValue(9956)]]);
    const target = { auctionAttemptId: 1n, ...ninety };
    const alone = await harness({ businesses: [linked(YEOUBI)], values: shared })
      .decideForWorkspace({ workspaceId: 4n, month, auctionAttemptIds: [1n], withModels: true });
    const household = await harness({ businesses: [linked(HAEDEUL), linked(SOLHYANG), linked(YEOUBI)], values: shared })
      .decideForWorkspace({ workspaceId: 5n, month, auctionAttemptIds: [1n], withModels: true });
    expect(learnedPickFor(decisionForBusiness(household, { supplierPartyId: YEOUBI }), target))
      .toEqual(learnedPickFor(decisionForBusiness(alone, { supplierPartyId: YEOUBI }), target));
  });

  test("운영자가 그 업체를 둘러보면 스위치를 보지 않고 워크스페이스 화면과 같은 값을 낸다", async () => {
    const shared = values([[1n, learnedValue(9956)]]);
    const own = await decide(harness({ values: shared }));
    const browsed = on(await decide(harness({ businesses: [], values: shared }), { kind: "firm", supplierPartyId: HAEDEUL }));
    expect(browsed.linked).toBe(true);
    expect(learnedPickFor(browsed, { auctionAttemptId: 1n, ...ninety })?.firm)
      .toEqual(learnedPickFor(own, { auctionAttemptId: 1n, ...ninety })?.firm);
  });
});
