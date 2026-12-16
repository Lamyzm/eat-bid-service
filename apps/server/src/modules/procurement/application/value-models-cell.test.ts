import { describe, expect, test } from "bun:test";
import { bidRate, canonicalDecimal, fixedClock, krw, Temporal } from "@eatbid/domain";

import { accountLearnedFirm } from "../../../../fixtures/learned-firm.fixture";
import { createUnitOfWork } from "../../../platform/database/unit-of-work";
import type { RegisteredBusinessRecord } from "../../account/application/account-repository";
import { MARKET_PICK_FIXTURE } from "../domain/__fixtures__/market-position-pick";
import { kstMonth } from "../domain/kst-month";
import { floorRelativeRatio, type MarketRound } from "../domain/market-position-pick";
import { selectValueModel } from "../domain/value-model-selection";
import { DecideLearnedPick } from "./decide-learned-pick";
import type { FirmValueModels } from "./decide-firm-value-models";
import { DecideMarketPick } from "./decide-market-pick";
import type { LearnedPickModelRecord } from "./learned-pick-reader";
import { valueModelsCellFor } from "./value-models-cell";
import { learnedReaderOf, marketRoundsOf } from "../../../../fixtures/per-firm-readers";

const FIRM = BigInt(3450);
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

function subject(withModels: FirmValueModels | null) {
  const clock = fixedClock(Temporal.Instant.from("2026-12-06T01:00:00Z"));
  const snapshot = createUnitOfWork({ transaction: (work) => work({ execute: async () => [] }) });
  const businesses = { find: async () => ({ kind: "not-found" as const }), list: async () => [business] };
  const decideMarketPick = new DecideMarketPick(snapshot, businesses, marketRoundsOf({ findRounds: async () => rounds }), clock);
  const reader = {
    read: async () => ({
      valueBuild: { buildId: BigInt(900), computedAt: Temporal.Instant.from("2026-12-05T18:10:00Z") },
      byAuction: new Map([[BigInt(1), { kind: "value" as const, multipleTenThousandths: 9887, memoryRounds: 412, model }]]),
    }),
  };
  return new DecideLearnedPick(snapshot, accountLearnedFirm({ businesses: [business] }), learnedReaderOf(reader), decideMarketPick,
    { decide: async () => withModels });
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

  test("값 모델 목록을 요청하지 않았거나 재료를 읽지 못했으면 칸이 없다", async () => {
    const unasked = await subject(models).decide({ scope: { kind: "firm", supplierPartyId: FIRM }, month, auctionAttemptIds: [BigInt(1)] });
    const unreadable = await subject(null).decide({ scope: { kind: "firm", supplierPartyId: FIRM }, month, auctionAttemptIds: [BigInt(1)], withModels: true });

    expect(valueModelsCellFor(unasked, ninety)).toBeNull();
    expect(valueModelsCellFor(unreadable, ninety)).toBeNull();
  });
});
