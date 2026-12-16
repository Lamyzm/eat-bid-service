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
});
