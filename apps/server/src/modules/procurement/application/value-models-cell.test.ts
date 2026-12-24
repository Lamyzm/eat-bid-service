import { describe, expect, test } from "bun:test";
import { bidRate, canonicalDecimal, fixedClock, krw, Temporal } from "@eatbid/domain";

import { accountLearnedFirm } from "../../../../fixtures/learned-firm.fixture";
import { createUnitOfWork } from "../../../platform/database/unit-of-work";
import type { RegisteredBusinessRecord } from "../../account/application/account-repository";
import { positionBids } from "../domain/bid-position-rule";
import { MARKET_PICK_FIXTURE } from "../domain/__fixtures__/market-position-pick";
import { kstMonth } from "../domain/kst-month";
import { floorRelativeRatio, type MarketRound } from "../domain/market-position-pick";
import { selectValueModel } from "../domain/value-model-selection";
import { DecideLearnedPick } from "./decide-learned-pick";
import type { FirmValueModels } from "./decide-firm-value-models";
import { DecideMarketPick } from "./decide-market-pick";
import type { LearnedPickModelRecord } from "./learned-pick-reader";
import { businessValueFor, businessValueLedgerEntries } from "./decide-business-value";
import { valueModelsCellFor } from "./value-models-cell";
import { learnedReaderOf, marketRoundsOf } from "../../../../fixtures/per-firm-readers";
import { valueReads } from "../../../../fixtures/value-reads.fixture";

const FIRM = BigInt(8004);
const month = kstMonth("2026-12");
const rounds: MarketRound[] = [0, 1, 2].flatMap(() => MARKET_PICK_FIXTURE.rounds.map((ratios) => ({
  competitorRatios: ratios.map((ratio) => floorRelativeRatio(canonicalDecimal(ratio, 8))),
})));
const model: LearnedPickModelRecord = {
  modelBuildId: BigInt(77),
  sha256: "0123456789abcdef".repeat(4),
  trainedBy: "research-freeze",
  codeVersion: "learned-pick-2026.12.0",
  openedMonth: month,
  trainingFromMonth: kstMonth("2023-11"),
  trainingThroughMonth: kstMonth("2026-10"),
  validationMonth: kstMonth("2026-11"),
  validationRatioToB0: canonicalDecimal("1.065600", 6),
};
const business: RegisteredBusinessRecord = {
  registeredBusinessId: FIRM,
  businessNumber: "1234567890",
  registeredAt: Temporal.Instant.from("2026-10-10T02:25:00Z"),
  supplier: { kind: "linked", supplierPartyId: FIRM },
  location: null,
};
const ninety = { auctionAttemptId: BigInt(1), baseAmount: krw(canonicalDecimal("10000000.00", 2)), floorRate: bidRate(canonicalDecimal("90.000", 3)) };

/** 6개월 창(2026-06~11)에서 V6가 크게 앞서는 업체다. */
const wins = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"].flatMap((m) => [
  { month: m, modelId: "k2" as const, replayWins: 1, auctionCount: 30 },
  { month: m, modelId: "v6" as const, replayWins: 3, auctionCount: 30 },
  { month: m, modelId: "b0" as const, replayWins: 1, auctionCount: 30 },
]);
const models: FirmValueModels = {
  selection: {
    selection: selectValueModel(wins, "2026-12"),
    score: { buildId: BigInt(9), calculationVersion: "vcr2-x", computedAt: Temporal.Instant.from("2026-12-01T00:00:00Z") },
    asOf: Temporal.Instant.from("2026-12-06T01:00:00Z"),
  },
  segment: {
    kind: "picked",
    window: { fromMonth: kstMonth("2026-09"), throughMonth: kstMonth("2026-11") } as never,
    firmRounds: 120,
    marketRounds: 31256,
    values: [{
      auctionAttemptId: BigInt(1), state: "picked", amount: krw(canonicalDecimal("8915400.00", 2)),
      pick: {
        multiple: "0.9906", baseBand: 4, participantBand: 2, expectedParticipants: 20, participationSource: "organization",
        cellRounds: 12, baseBandRounds: 40, inSampleExpectedWinsPerRound: 0.04,
      },
    }],
  },
};

function subject(withModels: FirmValueModels | null, broken?: "learned" | "market") {
  const clock = fixedClock(Temporal.Instant.from("2026-12-06T01:00:00Z"));
  const snapshot = createUnitOfWork({ transaction: (work) => work({ execute: async () => [] }) });
  const businesses = { find: async () => ({ kind: "not-found" as const }), list: async () => [business] };
  const decideMarketPick = new DecideMarketPick(snapshot, businesses, marketRoundsOf({
    findRounds: async () => { if (broken === "market") throw new Error("시장 읽기 실패"); return rounds; },
  }), clock, valueReads());
  const reader = {
    read: async () => { if (broken === "learned") throw new Error("값 표 읽기 실패"); return {
      valueBuild: { buildId: BigInt(900), computedAt: Temporal.Instant.from("2026-12-05T18:10:00Z") },
      byAuction: new Map([[BigInt(1), { kind: "value" as const, multipleTenThousandths: 9887, memoryRounds: 412, model }]]),
    }; },
  };
  return new DecideLearnedPick(snapshot, accountLearnedFirm({ businesses: [business] }), learnedReaderOf(reader), decideMarketPick, valueReads(),
    { decide: async () => withModels, decideFirms: async (input) => new Map(input.supplierPartyIds.map((id) => [id, withModels])) });
}

describe("값 모델 목록 칸", () => {
  test("선정과 모델마다 이 공고 값·6개월 성적을 등록부 순서(K2·V6·B0)로 싣는다", async () => {
    const decision = await subject(models).decide({ scope: { kind: "firm", supplierPartyId: FIRM }, month, auctionAttemptIds: [BigInt(1)], withModels: true });
    const cell = valueModelsCellFor(decision, ninety);

    expect(cell?.selection).toMatchObject({ modelId: "v6", reason: "leader", windowFrom: "2026-06", windowTo: "2026-11" });
    expect(cell?.scoreComputedAt?.toString()).toBe("2026-12-01T00:00:00Z");
    expect(cell?.models.map((line) => [line.modelId, line.windowWins])).toEqual([["k2", 6], ["v6", 18], ["b0", 6]]);
    expect(String(cell?.models[0]?.value?.baseRelativeRate)).toBe("88.9830");
    expect(String(cell?.models[1]?.value?.amount.amount)).toBe("8915400.00");
    expect(cell?.models[2]?.value).not.toBeNull();
  });

  test("기초금액을 비운 공고(금액을 받지 않는 줄)는 선정·성적만 있고 값은 모두 비운다", async () => {
    const decision = await subject(models).decide({ scope: { kind: "firm", supplierPartyId: FIRM }, month, auctionAttemptIds: [BigInt(1)], withModels: true });
    const cell = valueModelsCellFor(decision, { ...ninety, baseAmount: null });

    expect(cell?.selection.modelId).toBe("v6");
    expect(cell?.models.every((line) => line.value === null)).toBe(true);
  });

  test("재료를 읽지 못했으면 선정을 지어내지 않고 칸이 없다", async () => {
    const unreadable = await subject(null).decide({ scope: { kind: "firm", supplierPartyId: FIRM }, month, auctionAttemptIds: [BigInt(1)], withModels: true });

    expect(valueModelsCellFor(unreadable, ninety)).toBeNull();
  });
});

/** 창 6개월에서 `leader`가 크게 앞서는 성적이다. */
function selectionFavoring(leader: "k2" | "v6" | "b0"): FirmValueModels["selection"] {
  const rows = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"].flatMap((m) =>
    (["k2", "v6", "b0"] as const).map((modelId) => ({ month: m, modelId, replayWins: modelId === leader ? 3 : 1, auctionCount: 30 })));
  return { ...models.selection, selection: selectValueModel(rows, "2026-12") };
}

async function valueWith(firmModels: FirmValueModels | null) {
  const decision = await subject(firmModels).decide({ scope: { kind: "firm", supplierPartyId: FIRM }, month, auctionAttemptIds: [BigInt(1)] });
  const access = { kind: "granted" } as never;
  return businessValueFor({ auction: ninety, business: { supplierPartyId: FIRM }, access, learned: decision, rule: null });
}

describe("고객 값 한 칸은 이번 달 선정 모델을 먼저 쓴다(ADR 0124)", () => {
  test("선정이 V6면 그 공고의 V6 값을 낸다. 장부에는 segment-pick 줄로 남는다", async () => {
    const value = await valueWith({ selection: selectionFavoring("v6"), segment: models.segment });

    expect(value).toMatchObject({ kind: "value", method: "segment-pick" });
    expect(String(value.kind === "value" ? value.position.amount.amount : "")).toBe("8915400.00");
    const [entry] = businessValueLedgerEntries(ninety, null, [value]);
    expect(entry).toMatchObject({ method: "segment-pick", methodVersion: "2026-12-05", supplierPartyId: FIRM, basisCount: 120 });
  });

  test("선정이 V6인데 이 공고에 V6 값이 없으면(새 공고·기억 문턱 미달) 그 업체 B0를 낸다", async () => {
    const segment = models.segment;
    if (segment?.kind !== "picked") throw new Error("V6 값이 있는 재료여야 한다");
    const newAuction = await valueWith({ selection: selectionFavoring("v6"), segment: { ...segment, values: [] } });
    const fewRounds = await valueWith({
      selection: selectionFavoring("v6"),
      segment: { kind: "not-applicable", window: segment.window, firmRounds: 12, marketRounds: 0, reasons: ["market-rounds-below-minimum"] } as never,
    });

    expect(newAuction).toMatchObject({ kind: "value", method: "market-pick" });
    expect(fewRounds).toMatchObject({ kind: "value", method: "market-pick" });
  });

  test("선정이 B0면 K2 값이 있어도 B0를 낸다", async () => {
    const value = await valueWith({ selection: selectionFavoring("b0"), segment: null });

    expect(value).toMatchObject({ kind: "value", method: "market-pick", source: { kind: "selected-market" } });
  });

  test("선정이 K2면 그 공고의 K2 값을 낸다", async () => {
    expect(await valueWith({ selection: selectionFavoring("k2"), segment: null })).toMatchObject({ method: "learned" });
  });
});

/** 공고에 전국 규칙 값이 서 있어도 그 값으로 메우지 않는지 보려고 규칙 1순위를 함께 넣는다. */
async function valueReading(options: { readonly models?: FirmValueModels | null; readonly broken?: "learned" | "market"; readonly auctionAttemptId?: bigint }) {
  const auctionAttemptId = options.auctionAttemptId ?? ninety.auctionAttemptId;
  const decision = await subject(options.models === undefined ? { selection: selectionFavoring("k2"), segment: null } : options.models, options.broken)
    .decide({ scope: { kind: "firm", supplierPartyId: FIRM }, month, auctionAttemptIds: [auctionAttemptId] });
  const rule = positionBids({
    baseAmount: ninety.baseAmount,
    floorRate: ninety.floorRate,
    participation: { bidCount: 20, observedAt: Temporal.Instant.from("2026-12-06T00:00:00Z") },
    deadlineAt: Temporal.Instant.from("2026-12-07T01:00:00Z"),
  });
  expect(rule.state).toBe("applicable");
  return businessValueFor({ auction: { ...ninety, auctionAttemptId }, business: { supplierPartyId: FIRM }, access: { kind: "granted" } as never, learned: decision, rule });
}

describe("값 재료를 읽지 못하면 다른 방식의 금액으로 메우지 않는다(#1308)", () => {
  const unread = { kind: "not-computed", readFailed: true } as const;

  test("이번 달 선정을 읽지 못하면 K2 값이 있어도 내지 않고, 장부에도 남기지 않는다", async () => {
    const value = await valueReading({ models: null });

    expect(value).toEqual(unread);
    expect(businessValueLedgerEntries(ninety, null, [value])).toEqual([]);
  });

  test("선정이 V6인데 V6 재료를 읽지 못하면 B0로 물러서지 않는다", async () => {
    expect(await valueReading({ models: { selection: selectionFavoring("v6"), segment: null } })).toEqual(unread);
  });

  test("선정이 K2인데 K2 값 표를 읽지 못하면 B0로 물러서지 않는다", async () => {
    expect(await valueReading({ broken: "learned" })).toEqual(unread);
  });

  test("선정이 B0인데 업체 시장을 읽지 못하면 전국 규칙으로 물러서지 않는다", async () => {
    expect(await valueReading({ models: { selection: selectionFavoring("b0"), segment: null }, broken: "market" })).toEqual(unread);
  });

  test("선정이 K2인데 새 공고라 K2 값이 없고 업체 시장도 읽지 못하면 전국 규칙으로 물러서지 않는다", async () => {
    expect(await valueReading({ broken: "market", auctionAttemptId: BigInt(2) })).toEqual(unread);
    // 시장을 읽은 회차라면 같은 공고에 그 업체 B0가 나간다.
    expect(await valueReading({ auctionAttemptId: BigInt(2) })).toMatchObject({ kind: "value", method: "market-pick" });
  });

  test("업체 시장을 읽지 못해도 선정이 K2이고 K2 값이 있으면 그 값은 그대로 낸다", async () => {
    expect(await valueReading({ broken: "market" })).toMatchObject({ kind: "value", method: "learned" });
  });

  test("성적이 아직 없는 업체는 읽기 실패가 아니라 전국 1등(K2)을 받는다", async () => {
    const noScore: FirmValueModels = {
      selection: { ...models.selection, selection: selectValueModel([], "2026-12"), score: null },
      segment: null,
    };
    expect(noScore.selection.selection.reason).toBe("few-records");
    expect(await valueReading({ models: noScore })).toMatchObject({ kind: "value", method: "learned" });
  });
});
