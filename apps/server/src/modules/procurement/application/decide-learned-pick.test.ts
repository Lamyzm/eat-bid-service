import { describe, expect, test } from "bun:test";
import { baseRelativeBidRate, bidRate, canonicalDecimal, fixedClock, krw, Temporal } from "@eatbid/domain";

import { createUnitOfWork } from "../../../platform/database/unit-of-work";
import type { RegisteredBusinessRecord } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { MARKET_PICK_FIXTURE } from "../domain/__fixtures__/market-position-pick";
import { kstMonth } from "../domain/kst-month";
import { floorRelativeRatio, type MarketRound } from "../domain/market-position-pick";
import { DecideLearnedPick, householdPickFor, learnedPickFor, type LearnedPickCellRecord, type LearnedPickDecision, type LearnedPickScope } from "./decide-learned-pick";
import { DecideMarketPick, marketPickCellFor, type MarketPickCell } from "./decide-market-pick";
import type { LearnedPickLookup, LearnedPickModelRecord, LearnedPickReader, LearnedPickValues } from "./learned-pick-reader";
import type { LearnedPickSwitchStore } from "./learned-pick-switch-store";
import type { MarketRoundReader } from "./market-round-reader";

const CHEONGSOL = 1946n;
const OTTOGI = 101n;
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
  /** 워크스페이스에 켜진 업체다. null이면 꺼짐, "unreadable"이면 스위치를 읽는 순간 실패한다. */
  readonly enabled?: bigint | null | "unreadable";
  readonly businesses?: readonly RegisteredBusinessRecord[];
  /** 값 표 읽기 결과다. "unreadable"이면 읽는 순간 실패한다. */
  readonly values?: LearnedPickValues | "unreadable";
  readonly market?: MarketRoundReader;
  /** 값 표에 물은 업체와 공고를 모은다. */
  readonly asked?: { supplierPartyId: bigint; auctionAttemptIds: readonly bigint[] }[];
  /** 맞춤 시장에 물은 업체 묶음을 모은다. */
  readonly markets?: (readonly bigint[])[];
}) {
  const clock = fixedClock(Temporal.Instant.from("2026-12-06T01:00:00Z"));
  const snapshot = createUnitOfWork({ transaction: (work) => work({ execute: async () => [] }) });
  const businesses: RegisteredBusinessReader = {
    find: async () => ({ kind: "not-found" }),
    list: async () => options.businesses ?? [linked(CHEONGSOL), linked(OTTOGI)],
  };
  const switches: LearnedPickSwitchStore = {
    findEnabled: async (_transaction, workspaceId) => {
      if (options.enabled === "unreadable") throw new Error("스위치 표에 닿지 못했다");
      const enabled = options.enabled === undefined ? CHEONGSOL : options.enabled;
      return enabled === null ? null : {
        workspaceId,
        supplierPartyId: enabled,
        enabledAt: Temporal.Instant.from("2026-12-06T00:00:00Z"),
        enabledByPrincipalId: 1n,
      };
    },
    listEnabled: async () => [],
    findWorkspaceName: async () => "아버님 워크스페이스",
    enable: async () => undefined,
    disable: async () => false,
  };
  const reader: LearnedPickReader = {
    read: async (input) => {
      options.asked?.push(input);
      if (options.values === "unreadable") throw new Error("mart 표에 닿지 못했다");
      return options.values ?? values([]);
    },
  };
  const baseMarket = options.market ?? { findRounds: async () => rounds };
  const market: MarketRoundReader = {
    findRounds: async (transaction, query) => {
      options.markets?.push(query.supplierPartyIds);
      return await baseMarket.findRounds(transaction, query);
    },
  };
  const decideMarketPick = new DecideMarketPick(snapshot, businesses, market, clock);
  return new DecideLearnedPick(snapshot, businesses, switches, reader, decideMarketPick);
}

const workspace: LearnedPickScope = { kind: "workspace", workspaceId: 4n };

const SHINSUNG = 102n;

/** 학습 업체 금액과 다른 사업장 칸의 모든 금액(두 장·한 장)이다. */
function amountsOf(cell: LearnedPickCellRecord | null) {
  if (cell === null || cell.firm.state === "not-applicable") throw new Error("학습 업체 금액이 있어야 한다");
  const result = cell.others?.result;
  if (result?.state !== "applicable") throw new Error("다른 사업장 맞춤이 골라져야 한다");
  return { firm: cell.firm.position.amount.amount, others: [...result.positions, result.single].map((position) => position.amount.amount) };
}

/** 예비는 두 장 뒤 3순위부터 빈틈 없이 이어진다. */
function spareOrders(cell: MarketPickCell | null): number[] {
  return cell?.spares.map((spare) => spare.order) ?? [];
}

async function decide(subject: DecideLearnedPick, scope = workspace, auctionAttemptIds: readonly bigint[] = [1n]) {
  return await subject.decide({ scope, month, auctionAttemptIds });
}

function on(decision: LearnedPickDecision): Extract<LearnedPickDecision, { kind: "on" }> {
  if (decision.kind !== "on") throw new Error("학습 맞춤이 켜진 결정이어야 한다");
  return decision;
}

describe("학습 맞춤 결정", () => {
  test("스위치가 꺼진 워크스페이스는 off이고 값 표도 맞춤 시장도 읽지 않는다", async () => {
    const asked: { supplierPartyId: bigint; auctionAttemptIds: readonly bigint[] }[] = [];
    const markets: (readonly bigint[])[] = [];
    const decision = await decide(harness({ enabled: null, asked, markets }));
    expect(decision).toEqual({ kind: "off" });
    expect(asked).toHaveLength(0);
    expect(markets).toHaveLength(0);
    expect(learnedPickFor(decision, { auctionAttemptId: 1n, ...ninety })).toBeNull();
  });

  test("스위치를 읽지 못하면 꺼짐으로 삼키지 않고 실패를 올린다", async () => {
    // 꺼짐으로 삼키면 켜 둔 업체가 아무 표시 없이 지금 계산식 값을 받는다.
    const failure = await decide(harness({ enabled: "unreadable" })).then(() => null, (error: unknown) => error);
    expect(failure).toBeInstanceOf(Error);
  });

  test("K2 값이 있으면 저장한 배수와 지금 기초금액·하한율로 금액을 만들고 모형 근거를 단다", async () => {
    const asked: { supplierPartyId: bigint; auctionAttemptIds: readonly bigint[] }[] = [];
    const decision = await decide(harness({ values: values([[1n, learnedValue(9956)]]), asked }), workspace, [1n, 2n]);
    expect(asked).toEqual([{ supplierPartyId: CHEONGSOL, auctionAttemptIds: [1n, 2n] }]);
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

  test("값 줄이 없고 그 달 모형이 있으면 값 없음으로 그 업체 혼자의 이번 달 맞춤 한 장으로 물러선다", async () => {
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

  test("그 공고의 개찰 달 모형이 없으면 모형 없음으로 물러선다", async () => {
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

  test("켠 업체가 이제 워크스페이스 등록에 이어지지 않으면 값이 있어도 등록 끊김으로 물러선다", async () => {
    const decision = on(await decide(harness({ businesses: [linked(OTTOGI)], values: values([[1n, learnedValue(9956)]]) })));
    expect(decision.linked).toBe(false);
    expect(learnedPickFor(decision, { auctionAttemptId: 1n, ...ninety })?.firm)
      .toMatchObject({ state: "fallback", reason: "registration-unlinked" });
  });

  test("하한율 88% 공고와 하한율 미관측 공고는 학습 맞춤 칸이 없다", async () => {
    const decision = await decide(harness({ values: values([[1n, learnedValue(9956)]]) }));
    const eightyEight = { ...ninety, floorRate: bidRate(canonicalDecimal("88.000", 3)) };
    expect(learnedPickFor(decision, { auctionAttemptId: 1n, ...eightyEight })).toBeNull();
    expect(learnedPickFor(decision, { auctionAttemptId: 1n, ...ninety, floorRate: null })).toBeNull();
  });

  test("같은 워크스페이스의 다른 사업장은 학습 맞춤 업체를 뺀 묶음으로 지금 계산식 맞춤을 받는다", async () => {
    const markets: (readonly bigint[])[] = [];
    const decision = on(await decide(harness({
      businesses: [linked(CHEONGSOL), linked(OTTOGI), linked(OTTOGI)],
      values: values([[1n, learnedValue(9956)]]),
      markets,
    })));
    // 학습 업체 혼자의 물러설 맞춤 한 번, 나머지 사업장 묶음 한 번이다. 같은 번호가 둘 등록돼도 업체는 하나다.
    expect(markets).toEqual([[CHEONGSOL], [OTTOGI]]);
    expect(decision.others).toMatchObject({ kind: "picked", linkedBusinesses: 1 });
    const cell = learnedPickFor(decision, { auctionAttemptId: 1n, ...ninety });
    expect(cell?.others?.result.state).toBe("applicable");
  });

  test("학습 값이 다른 사업장 맞춤 자리와 같은 배수면 그 자리를 첫 예비로 바꿔 한 공고에 원 단위까지 같은 금액이 나가지 않는다", async () => {
    const decided = on(await decide(harness({ values: values([]) })));
    if (decided.others?.kind !== "picked") throw new Error("다른 사업장 맞춤이 골라져야 한다");
    const before = marketPickCellFor(decided.others, ninety);
    if (before.result.state !== "applicable") throw new Error("다른 사업장 맞춤이 골라져야 한다");
    // 다른 사업장(오뚜기 하나)의 한 장과 같은 배수를 학습 값으로 준다.
    const clashing = Number.parseInt(decided.others.single.multiples[0]!.replace(".", ""), 10);
    const cell = learnedPickFor({ ...decided, values: values([[1n, learnedValue(clashing)]]) }, { auctionAttemptId: 1n, ...ninety });

    expect(cell?.firm).toMatchObject({ state: "learned", position: { amount: before.result.single.amount } });
    const { firm, others } = amountsOf(cell);
    expect(others).not.toContain(firm);
    const replaced = { order: 1, amount: before.spares[0]!.amount, baseRelativeRate: before.spares[0]!.baseRelativeRate };
    expect(cell?.others?.result).toMatchObject({ state: "applicable", positions: [replaced], single: replaced });
    expect(cell?.others?.spares.map((spare) => spare.amount)).toEqual(before.spares.slice(1).map((spare) => spare.amount));
    expect(spareOrders(cell?.others ?? null)).toEqual([3, 4]);
  });

  test("학습 업체가 물러선 한 장이 다른 사업장 두 장·한 장과 겹쳐도 같은 금액을 내지 않고 두 장은 낮은 금액이 1번이다", async () => {
    // 시험 시장은 업체와 무관하게 같은 회차라, 청솔 혼자의 한 장과 다른 사업장(오뚜기·신성) 묶음의 한 장이 같은 배수로 겹친다.
    const decided = on(await decide(harness({ businesses: [linked(CHEONGSOL), linked(OTTOGI), linked(SHINSUNG)] })));
    if (decided.others?.kind !== "picked" || decided.fallback.kind !== "picked") throw new Error("두 맞춤이 골라져야 한다");
    expect(decided.others.single.multiples).toEqual(decided.fallback.single.multiples);
    const cell = learnedPickFor(decided, { auctionAttemptId: 1n, ...ninety });

    expect(cell?.firm).toMatchObject({ state: "fallback", reason: "no-value" });
    const { firm, others } = amountsOf(cell);
    expect(others).not.toContain(firm);
    const result = cell?.others?.result;
    if (result?.state !== "applicable") throw new Error("다른 사업장 맞춤이 골라져야 한다");
    expect(result.positions.map((position) => position.order)).toEqual([1, 2]);
    const [low, high] = result.positions.map((position) => BigInt(position.amount.amount.replace(".", "")));
    expect(low! < high!).toBe(true);
    expect(spareOrders(cell?.others ?? null)).toEqual([3, 4]);
  });

  test("학습 업체가 아닌 사업장은 등록 순으로 집 안 맞춤의 낮은 금액부터 한 자리씩, 모자라면 예비를 받고 서로 같은 금액이 없다", async () => {
    const GAYA = 103n;
    const decision = await decide(harness({ businesses: [linked(CHEONGSOL), linked(OTTOGI), linked(SHINSUNG), linked(GAYA)] }));
    if (decision.kind !== "on") throw new Error("학습 맞춤이 켜진 결정이어야 한다");
    expect(decision.otherSupplierPartyIds).toEqual([OTTOGI, SHINSUNG, GAYA]);
    const target = { auctionAttemptId: 1n, ...ninety };
    const cell = learnedPickFor(decision, target);
    const result = cell?.others?.result;
    if (result?.state !== "applicable" || cell?.firm.state === "not-applicable") throw new Error("두 칸이 골라져야 한다");
    const picked = [OTTOGI, SHINSUNG, GAYA].map((party) => householdPickFor(decision, target, party));
    expect(picked.map((record) => record?.state)).toEqual(["fallback", "fallback", "fallback"]);
    const amounts = picked.map((record) => record?.state === "fallback" ? record.position.amount.amount : null);
    expect(amounts).toEqual([
      result.positions[0]!.amount.amount,
      result.positions[1]!.amount.amount,
      cell?.others?.spares[0]!.amount.amount ?? null,
    ]);
    expect(new Set([...amounts, cell?.firm.position.amount.amount]).size).toBe(4);
    // 학습 업체 자신과 이 계정에 없는 업체는 집 안 맞춤 자리가 없다.
    expect(householdPickFor(decision, target, CHEONGSOL)).toBeNull();
    expect(householdPickFor(decision, target, 999n)).toBeNull();
    // 하한율 88 공고는 학습 칸이 없으니 집 안 맞춤도 없다.
    expect(householdPickFor(decision, { ...target, floorRate: bidRate(canonicalDecimal("88.000", 3)) }, OTTOGI)).toBeNull();
  });

  test("학습 업체가 아닌 사업장이 하나면 집 안 맞춤의 한 장을 받는다", async () => {
    const decision = await decide(harness({}));
    if (decision.kind !== "on") throw new Error("학습 맞춤이 켜진 결정이어야 한다");
    const target = { auctionAttemptId: 1n, ...ninety };
    const result = learnedPickFor(decision, target)?.others?.result;
    if (result?.state !== "applicable") throw new Error("다른 사업장 맞춤이 골라져야 한다");
    expect(householdPickFor(decision, target, OTTOGI)).toEqual({
      state: "fallback",
      reason: "no-value",
      position: { amount: result.single.amount, baseRelativeRate: result.single.baseRelativeRate },
      marketRounds: result.marketRounds,
    });
  });

  test("다른 사업장이 없으면 다른 사업장 칸은 null이다", async () => {
    const decision = on(await decide(harness({ businesses: [linked(CHEONGSOL)] })));
    expect(decision.others).toBeNull();
    expect(learnedPickFor(decision, { auctionAttemptId: 1n, ...ninety })?.others).toBeNull();
  });

  test("운영자가 그 업체를 둘러보면 스위치를 보지 않고 워크스페이스 화면과 같은 값을 낸다", async () => {
    const shared = values([[1n, learnedValue(9956)]]);
    const own = await decide(harness({ values: shared }));
    const browsed = on(await decide(harness({ enabled: null, values: shared }), { kind: "firm", supplierPartyId: CHEONGSOL }));
    expect(browsed.linked).toBe(true);
    expect(browsed.others).toBeNull();
    expect(learnedPickFor(browsed, { auctionAttemptId: 1n, ...ninety })?.firm)
      .toEqual(learnedPickFor(own, { auctionAttemptId: 1n, ...ninety })?.firm);
  });
});
