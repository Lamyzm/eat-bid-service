import { describe, expect, test } from "bun:test";
import { canonicalDecimal, krw, Temporal, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import { DecideValueModelSelection } from "./decide-value-model-selection";
import type { ValueCheckScoreRecord, ValueCheckScoreRowRecord, ValueModelId } from "./value-check-score-reader";

// 2026-12-16 KST는 12월이다. 창은 2026-06~11이다.
const clock: Clock = { now: () => Temporal.Instant.from("2026-12-16T01:00:00Z") };
const won = krw(canonicalDecimal("1000000.00", 2));

function row(month: string, modelId: ValueModelId, wins: number | null): ValueCheckScoreRowRecord {
  const figures = { expectedWins: canonicalDecimal("1.000000", 6), replayWins: wins ?? 0, expectedAmount: won, replayAmount: won };
  return {
    month,
    modelId,
    auctionCount: 40,
    outcome: wins === null ? "no-model" : "computed",
    actual: figures,
    model: wins === null
      ? null
      : { ...figures, modelVersion: `${modelId}-v`, winsDifference: { low: 0, high: 1 }, amountDifference: { low: 0, high: 1 } },
  };
}

function record(k2: number | null, v6: number, b0: number): ValueCheckScoreRecord {
  const months = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];
  return {
    buildId: BigInt(7),
    calculationVersion: "vcr2-abc",
    computedAt: Temporal.Instant.from("2026-12-01T00:10:00Z"),
    rows: months.flatMap((month) => [row(month, "k2", k2), row(month, "v6", v6), row(month, "b0", b0)]),
  };
}

function decide(found: ValueCheckScoreRecord | null) {
  const useCase = new DecideValueModelSelection(
    { readActive: async () => null, readActiveForFirm: async () => found, readActiveForFirms: async (ids) => new Map(ids.map((id) => [id, found])) },
    clock,
  );
  return Effect.runPromise(useCase.decide(BigInt(8001)));
}

describe("이번 달 선정 읽기", () => {
  test("성적이 없는 업체도 기록이 적어 전국 1등(K2)을 받고 계보는 비어 있다", async () => {
    const view = await decide(null);

    expect(view.selection).toMatchObject({ month: "2026-12", modelId: "k2", reason: "few-records" });
    expect(view.score).toBeNull();
  });

  test("지난 달 K2 보관 모형이 없어 K2 성적이 비면 기록이 적어 K2다", async () => {
    const view = await decide(record(null, 9, 3));

    expect(view.selection).toMatchObject({ modelId: "k2", reason: "few-records", windowFrom: "2026-06", windowTo: "2026-11" });
    expect(view.selection.windowWins).toEqual({ k2: null, v6: 54, b0: 18 });
  });

  test("세 모델 성적이 다 있으면 운 구간보다 크게 앞선 1등을 고르고 성적 계보를 붙인다", async () => {
    const view = await decide(record(3, 6, 3));

    expect(view.selection).toMatchObject({ modelId: "v6", reason: "leader", windowAuctionCount: 240 });
    expect(view.score).toEqual({
      buildId: BigInt(7),
      calculationVersion: "vcr2-abc",
      computedAt: Temporal.Instant.from("2026-12-01T00:10:00Z"),
    });
  });
});
