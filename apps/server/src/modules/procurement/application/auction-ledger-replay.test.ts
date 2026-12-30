import { describe, expect, test } from "bun:test";
import { baseRelativeBidRate, bidRate, canonicalDecimal, krw, Temporal } from "@eatbid/domain";

import type { MonthModelWins, SelectableValueModel } from "../domain/value-model-selection";
import {
  readReplayValues,
  replayKey,
  replayModelOf,
  replayOf as replayOfParty,
  selectedRoundsOf,
  type FirmReplayRecord,
  type ReplayFacts,
  type ReplayRoundRecord,
  type ReplayValueReader,
} from "./auction-ledger-replay";
import { ProcurementDependencyUnavailable } from "./failures";

const fact = (overrides: Partial<ReplayFacts> = {}) => ({
  auctionAttemptId: 11n,
  floorRate: bidRate(canonicalDecimal("90.000", 3)),
  baseAmount: krw(canonicalDecimal("10000000.00", 2)),
  openedAt: Temporal.Instant.from("2026-11-05T05:00:00Z"),
  ...overrides,
});

const round = (modelId: SelectableValueModel, multiple: number, won = false, inSample = false): ReplayRoundRecord => ({
  modelId,
  multipleTenThousandths: multiple,
  won,
  inSample,
});

/** 2026-05~10 여섯 달 성적이다. `leader` 모델이 달마다 5건, 나머지는 0건이라 11월 선정은 그 모델이다. */
function months(leader: SelectableValueModel): MonthModelWins[] {
  const out: MonthModelWins[] = [];
  for (const month of ["2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10"]) {
    for (const modelId of ["k2", "v6", "b0"] as const) out.push({ month, modelId, replayWins: modelId === leader ? 5 : 0, auctionCount: 30 });
  }
  return out;
}

function firm(leader: SelectableValueModel, rounds: readonly ReplayRoundRecord[]): FirmReplayRecord {
  return { months: months(leader), rounds: new Map([[11n, new Map(rounds.map((item) => [item.modelId, item]))]]) };
}

/** 업체 하나의 줄 하나만 본다. */
const replayOf = (facts: ReplayFacts, record: FirmReplayRecord | undefined) =>
  replayOfParty({ ...facts, supplierPartyId: 71n }, selectedRoundsOf({ build: null, byParty: new Map(record === undefined ? [] : [[71n, record]]) }));

describe("장부 줄의 다시 계산한 값", () => {
  test("그 개찰 달의 선정 모델 줄을 내고 기초금액 대비 %와 올림 금액으로 옮긴다", () => {
    const replay = replayOf(fact(), firm("v6", [round("k2", 9913), round("v6", 9925, true), round("b0", 9940)]));

    expect(replay).toEqual({
      state: "value",
      value: { rate: baseRelativeBidRate(canonicalDecimal("89.3250", 4)), amount: krw(canonicalDecimal("8932500.00", 2)) },
      modelId: "v6",
      won: true,
      inSample: false,
    });
  });

  test("선정 모델이 그 공고에 값을 내지 못했으면 그 업체 B0 값이다(지금 고객 값 차례와 같다)", () => {
    const replay = replayOf(fact(), firm("v6", [round("k2", 9913), round("b0", 9940)]));

    expect(replay.state === "value" && replay.modelId).toBe("b0");
  });

  test("선정한 K2 줄이 없을 때 같은 업체의 B0는 추천에만 쓰고 K2의 성적은 비워 둔다", () => {
    const record = firm("k2", [round("b0", 9940, true)]);

    expect(replayOf(fact(), record)).toMatchObject({ state: "value", modelId: "b0", won: true });
    expect(replayModelOf(fact(), record, "k2")).toEqual({ state: "none", reason: "not-computed" });
  });

  test("한국 시각으로 달이 바뀌면 같은 업체도 각 공고의 개찰 월에 맞는 모델을 쓴다", () => {
    const record = firm("v6", [round("k2", 9931), round("v6", 10002, true)]);
    const rounds = new Map(record.rounds);
    rounds.set(12n, rounds.get(11n)!);
    const select = selectedRoundsOf({ build: null, byParty: new Map([[71n, { ...record, rounds }]]) });
    const october = { ...fact({ openedAt: Temporal.Instant.from("2026-10-31T14:59:59Z") }), supplierPartyId: 71n };
    const november = { ...fact({ auctionAttemptId: 12n, openedAt: Temporal.Instant.from("2026-10-31T15:00:00Z") }), supplierPartyId: 71n };

    // 5~10월 성적이 모두 집계에 들어가는 첫 달이 11월이다.
    expect(replayOfParty(october, select)).toMatchObject({ state: "value", modelId: "k2", won: false });
    expect(replayOfParty(november, select)).toMatchObject({ state: "value", modelId: "v6", won: true });
    expect(replayOfParty(october, select)).toMatchObject({ state: "value", modelId: "k2", won: false });
  });

  test("하한 88% 공고는 지난 공고여도 드리지 않는 값이다", () => {
    const replay = replayOf(fact({ floorRate: bidRate(canonicalDecimal("88.000", 3)) }), firm("k2", [round("k2", 9913)]));

    expect(replay).toEqual({ state: "none", reason: "not-offered" });
  });

  test("재생 성적이 그 공고를 다시 계산하지 않았으면 계산 전이다", () => {
    expect(replayOf(fact({ auctionAttemptId: 99n }), firm("k2", [round("k2", 9913)]))).toEqual({ state: "none", reason: "not-computed" });
    expect(replayOf(fact(), undefined)).toEqual({ state: "none", reason: "not-computed" });
  });

  test("선정은 그 달 앞 여섯 달 성적만 본다 — 그 달의 재생 결과가 그 달 모델을 고르지 않는다", () => {
    // 11월 자체에는 B0가 압도적으로 이겼다고 해도 11월 선정은 5~10월 성적의 1등(K2)이다.
    const record = firm("k2", [round("k2", 9913), round("b0", 9940, true)]);
    const withNovember: FirmReplayRecord = {
      ...record,
      months: [...record.months, ...(["k2", "v6", "b0"] as const).map((modelId) => ({ month: "2026-11", modelId, replayWins: modelId === "b0" ? 30 : 0, auctionCount: 30 }))],
    };

    const replay = replayOf(fact(), withNovember);

    expect(replay.state === "value" && replay.modelId).toBe("k2");
  });

  test("표본 안 표시는 그 줄을 그대로 옮긴다", () => {
    const replay = replayOf(fact({ openedAt: Temporal.Instant.from("2026-04-05T05:00:00Z") }), firm("k2", [round("k2", 9913, false, true)]));

    expect(replay.state === "value" && replay.inSample).toBe(true);
  });
});

describe("다시 계산한 값 읽기", () => {
  test("하한 90% 줄의 업체·공고만 묻고 업체:공고 열쇠로 낸다", async () => {
    const asked: { supplierPartyIds: readonly bigint[]; auctionAttemptIds: readonly bigint[] }[] = [];
    const reader: ReplayValueReader = {
      read: async (input) => {
        asked.push(input);
        return { build: { buildId: 5441n, computedAt: Temporal.Instant.from("2026-12-17T02:17:06Z") }, byParty: new Map([[7n, firm("k2", [round("k2", 9913)])]]) };
      },
    };
    const facts = [
      { ...fact(), supplierPartyId: 7n },
      { ...fact({ auctionAttemptId: 12n, floorRate: bidRate(canonicalDecimal("88.000", 3)) }), supplierPartyId: 7n },
    ];

    const read = await readReplayValues(reader, facts);

    expect(asked).toEqual([{ supplierPartyIds: [7n], auctionAttemptIds: [11n] }]);
    expect(read.build?.buildId).toBe(5441n);
    expect(read.values.get(replayKey(7n, 11n))?.state).toBe("value");
    expect(read.values.get(replayKey(7n, 12n))).toEqual({ state: "none", reason: "not-offered" });
  });

  test("reader 없이 물으면 값이 없다고 말하지 않고 의존성 실패로 멈춘다", async () => {
    await expect(readReplayValues(null, [{ ...fact(), supplierPartyId: 7n }])).rejects.toBeInstanceOf(ProcurementDependencyUnavailable);
  });
});
