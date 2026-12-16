import { describe, expect, test } from "bun:test";
import { canonicalDecimal, krw, Temporal } from "@eatbid/domain";

import { foldModelScore } from "./value-check-model-score";
import type { ValueCheckScoreRecord, ValueCheckScoreRowRecord, ValueModelId } from "./value-check-score-reader";

// 2026-12-16 KST는 12월이다. 선정 창은 2026-06~11이다.
const asOf = Temporal.Instant.from("2026-12-16T01:00:00Z");
const MONTHS = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];

function figures(wins: number, expected: string) {
  const won = krw(canonicalDecimal(`${wins * 10_000_000}.00`, 2));
  return { expectedWins: canonicalDecimal(expected, 6), replayWins: wins, expectedAmount: won, replayAmount: won };
}

function row(
  month: string,
  modelId: ValueModelId,
  result: { readonly wins: number; readonly expected: string } | "below-memory-minimum" | "no-model",
): ValueCheckScoreRowRecord {
  const base = { month, modelId, auctionCount: 30, actual: figures(1, "1.000000") };
  if (typeof result === "string") return { ...base, outcome: result, model: null };
  return {
    ...base,
    outcome: "computed",
    model: {
      ...figures(result.wins, result.expected),
      modelVersion: `${modelId}-v`,
      winsDifference: { low: 0.5, high: 1.5 },
      amountDifference: { low: 5_000_000, high: 15_000_000 },
    },
  };
}

function record(rows: readonly ValueCheckScoreRowRecord[]): ValueCheckScoreRecord {
  return {
    buildId: BigInt(9),
    calculationVersion: "vcr2-abc",
    computedAt: Temporal.Instant.from("2026-12-01T00:10:00Z"),
    rows,
  };
}

describe("모델별 성적 접기", () => {
  test("달마다 실제 숫자 하나와 모델 줄을 등록부 차례(K2·V6·B0)로 싣고, 값을 못 낸 모델은 이유를 남긴다", () => {
    const view = foldModelScore(record([
      row("2026-11", "b0", "below-memory-minimum"),
      row("2026-11", "v6", { wins: 2, expected: "2.000000" }),
      row("2026-11", "k2", "no-model"),
    ]), asOf);
    expect(view.months).toHaveLength(1);
    expect(view.months[0]?.actual.replayWins).toBe(1);
    expect(view.months[0]?.models).toEqual([
      { state: "none", modelId: "k2", reason: "no-model" },
      expect.objectContaining({ state: "value", modelId: "v6", modelVersion: "v6-v", replayWins: 2 }),
      { state: "none", modelId: "b0", reason: "below-memory-minimum" },
    ]);
  });

  test("이번 달 선정은 같은 성적의 창 6달에서 정하고 판정은 선정 모델 줄로만 내린다", () => {
    // 여섯 달 모두 세 모델이 있고 V6가 문턱(1.5·√)을 넘게 앞선다 → V6 선정.
    const rows = MONTHS.flatMap((month) => [
      row(month, "k2", { wins: 1, expected: "1.000000" }),
      row(month, "v6", { wins: 5, expected: "5.000000" }),
      row(month, "b0", { wins: 1, expected: "1.000000" }),
    ]);
    const view = foldModelScore(record(rows), asOf);
    expect(view.selection).toMatchObject({ month: "2026-12", modelId: "v6", reason: "leader" });
    // V6 기대 5건 대 실제 1건이고 금액 구간이 0을 넘으므로 넘음이다. K2 줄로 판정했다면 1 대 1이라 넘음이 아니다.
    expect(view.verdict.mark).toBe("beats");
    expect(view.salesReadiness.multiplier).toBe(5);
  });

  test("창에 세 모델 성적이 다 있지 않은 달이 있으면 전국 1등(K2)을 선정하고 그 줄로 판정한다", () => {
    const rows = MONTHS.flatMap((month) => [
      row(month, "k2", { wins: 1, expected: "1.000000" }),
      row(month, "v6", month === "2026-06" ? "below-memory-minimum" : { wins: 5, expected: "5.000000" }),
      row(month, "b0", { wins: 1, expected: "1.000000" }),
    ]);
    const view = foldModelScore(record(rows), asOf);
    expect(view.selection).toMatchObject({ modelId: "k2", reason: "few-records" });
    expect(view.salesReadiness.multiplier).toBe(1);
  });
});
