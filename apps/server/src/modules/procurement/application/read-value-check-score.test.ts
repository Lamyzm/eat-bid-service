import { describe, expect, test } from "bun:test";
import { canonicalDecimal, krw, Temporal, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { ReplayFigures } from "../domain/value-check-verdict";
import { pickMonth, ReadValueCheckScore } from "./read-value-check-score";
import type { ValueCheckScoreRecord, ValueCheckScoreRowRecord } from "./value-check-score-reader";

const clock: Clock = { now: () => Temporal.Instant.from("2026-12-10T01:00:00Z") };

function replay(expected: string, wins: number, amount: string): ReplayFigures {
  const won = krw(canonicalDecimal(amount, 2));
  return { expectedWins: canonicalDecimal(expected, 6), replayWins: wins, expectedAmount: won, replayAmount: won };
}

function row(month: string, modelId: "b0" | "k2", computed: boolean): ValueCheckScoreRowRecord {
  return {
    month,
    modelId,
    auctionCount: 30,
    outcome: computed ? "computed" : "below-memory-minimum",
    actual: replay("2.000000", 2, "20000000.00"),
    model: computed
      ? {
        ...replay(modelId === "k2" ? "3.000000" : "2.500000", 3, "30000000.00"),
        modelVersion: `${modelId}-v`,
        winsDifference: { low: 0, high: 2 },
        amountDifference: { low: 0, high: 20_000_000 },
      }
      : null,
  };
}

function useCase(record: ValueCheckScoreRecord | null) {
  return new ReadValueCheckScore({ readActive: async () => record, readActiveForFirm: async () => null, readActiveForFirms: async () => new Map() }, clock);
}

describe("확인 대상 성적 읽기", () => {
  test("달마다 학습 값(K2)을 먼저 고르고, 없으면 계산식 값(B0), 둘 다 없으면 값 없음으로 둔다", () => {
    expect(pickMonth([row("2026-10", "b0", true), row("2026-10", "k2", true)]).view.eatbid)
      .toMatchObject({ state: "value", kind: "learned", modelVersion: "k2-v" });
    expect(pickMonth([row("2026-10", "b0", true), row("2026-10", "k2", false)]).view.eatbid)
      .toMatchObject({ state: "value", kind: "formula", modelVersion: "b0-v" });
    const none = pickMonth([row("2026-10", "b0", false), row("2026-10", "k2", false)]);
    expect(none.view.eatbid).toEqual({ state: "none" });
    expect(none.scored).toBeNull();
  });

  test("활성 성적에 줄이 없으면 없음을 결과로 돌려준다", async () => {
    const result = await Effect.runPromise(useCase(null).read(7n));
    expect(result.score).toEqual({ kind: "none" });
  });

  test("성적은 달 순으로 모아 근거와 함께 결론 표지·영업 준비 판정을 한 번 낸다", async () => {
    const months = ["2026-09", "2026-08", "2026-10"];
    const result = await Effect.runPromise(useCase({
      buildId: 41n,
      calculationVersion: "value-check-replay-1",
      computedAt: Temporal.Instant.from("2026-12-10T00:55:00Z"),
      rows: months.flatMap((month) => [row(month, "b0", true), row(month, "k2", true)]),
    }).read(7n));
    if (result.score.kind !== "scored") throw new Error("성적이 있어야 한다");
    expect(result.score.months.map((month) => month.month)).toEqual(["2026-08", "2026-09", "2026-10"]);
    expect(result.score.verdict).toMatchObject({ mark: "beats", months: 3, auctions: 90 });
    // 공고 90건은 영업 준비 문턱(200건) 아래다.
    expect(result.score.salesReadiness.readiness).toBe("undecided");
  });

  test("범위를 고르지 않으면 끝 달까지 12달이고, 고르면 그 범위만 낸다(#1041)", async () => {
    // 2023-12~2026-11 36달 성적이다.
    const months = Array.from({ length: 36 }, (_, index) => {
      const ordinal = 2023 * 12 + 11 + index;
      return `${Math.floor(ordinal / 12)}-${String((ordinal % 12) + 1).padStart(2, "0")}`;
    });
    const record = {
      buildId: 41n,
      calculationVersion: "vcr2-abc",
      computedAt: Temporal.Instant.from("2026-12-10T00:55:00Z"),
      rows: months.flatMap((month) => [row(month, "b0", true), row(month, "k2", true)]),
    };
    const read = (range?: { from?: string; to?: string }) =>
      Effect.runPromise(useCase(record).read(7n, { withModels: true, ...range === undefined ? {} : { range } }));
    const latest = await read();
    if (latest.score.kind !== "scored") throw new Error("성적이 있어야 한다");
    expect(latest.score.months.map((month) => month.month)).toEqual(months.slice(24));
    const all = await read({ from: "2023-12" });
    if (all.score.kind !== "scored") throw new Error("성적이 있어야 한다");
    expect(all.score.months).toHaveLength(36);
    // 선정은 고른 범위와 상관없이 같은 끝 12달로 정한다.
    expect(all.score.models?.selection).toEqual(latest.score.models?.selection);
    const picked = await read({ from: "2024-03", to: "2024-05" });
    if (picked.score.kind !== "scored") throw new Error("성적이 있어야 한다");
    expect(picked.score.models?.months.map((month) => month.month)).toEqual(["2024-03", "2024-04", "2024-05"]);
  });

  test("뒤집힌 범위나 36달보다 긴 범위는 범위 오류다", async () => {
    const record = {
      buildId: 41n,
      calculationVersion: "vcr2-abc",
      computedAt: Temporal.Instant.from("2026-12-10T00:55:00Z"),
      rows: [row("2026-11", "b0", true)],
    };
    for (const range of [{ from: "2026-11", to: "2026-10" }, { from: "2023-11", to: "2026-11" }, { from: "2023-01" }]) {
      const exit = await Effect.runPromiseExit(useCase(record).read(7n, { range }));
      expect(exit._tag).toBe("Failure");
    }
  });
});
