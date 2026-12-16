import { describe, expect, test } from "bun:test";
import { valueCheckScoreV1ResponseSchema } from "@eatbid/contracts";
import { canonicalDecimal, krw, Temporal } from "@eatbid/domain";

import type { ValueCheckScoreView } from "../../application/read-value-check-score";
import { toValueCheckScoreResponse } from "./operator-value-check-score.presenter";

const won = krw(canonicalDecimal("7080000.00", 2));
const figures = { expectedWins: canonicalDecimal("1.250000", 6), replayWins: 1, expectedAmount: won, replayAmount: won };
const asOf = Temporal.Instant.from("2026-12-16T01:00:00Z");

function scored(models: boolean): ValueCheckScoreView {
  return {
    kind: "scored",
    buildId: BigInt(9),
    calculationVersion: "vcr2-abc",
    computedAt: Temporal.Instant.from("2026-12-01T00:10:00Z"),
    verdict: { mark: "not-yet", months: 1, auctions: 30, amount: null, wins: null, replayDisagrees: false },
    salesReadiness: { readiness: "undecided", multiplier: null, z: null },
    months: [{ month: "2026-11", auctionCount: 30, actual: figures, eatbid: { state: "none" } }],
    ...models
      ? {
        models: {
          selection: {
            month: "2026-12",
            modelId: "k2",
            reason: "few-records",
            windowFrom: "2026-06",
            windowTo: "2026-11",
            windowWins: { k2: 3, v6: null, b0: 2 },
            windowAuctionCount: 30,
            ruleVersion: "sel-2026-12-16",
          },
          verdict: { mark: "not-yet", months: 1, auctions: 30, amount: null, wins: null, replayDisagrees: false },
          salesReadiness: { readiness: "undecided", multiplier: 1.234, z: null },
          months: [{
            month: "2026-11",
            auctionCount: 30,
            actual: figures,
            models: [
              { state: "value", modelId: "k2", modelVersion: "k2-v", ...figures },
              { state: "none", modelId: "v6", reason: "below-memory-minimum" },
              { state: "none", modelId: "b0", reason: "no-model" },
            ],
          }],
        },
      }
      : {},
  };
}

describe("확인 대상 성적 응답", () => {
  test("모델별 성적을 읽지 않았으면 models key를 싣지 않는다", () => {
    const response = toValueCheckScoreResponse(BigInt(3), { score: scored(false), asOf });
    expect(response.score.kind === "scored" && "models" in response.score).toBe(false);
    expect(valueCheckScoreV1ResponseSchema.safeParse(response).success).toBe(true);
  });

  test("모델별 성적은 계약을 지키고 창 낙찰을 등록부 차례 배열로 옮긴다", () => {
    const response = toValueCheckScoreResponse(BigInt(3), { score: scored(true), asOf });
    expect(valueCheckScoreV1ResponseSchema.safeParse(response).success).toBe(true);
    if (response.score.kind !== "scored") throw new Error("성적이 있어야 한다");
    expect(response.score.models?.selection.windowWins).toEqual([
      { modelId: "k2", replayWins: 3 },
      { modelId: "v6", replayWins: null },
      { modelId: "b0", replayWins: 2 },
    ]);
    expect(response.score.models?.salesReadiness.multiplier).toBe("1.23");
    expect(response.score.models?.months[0]?.models[1]).toEqual({ state: "none", modelId: "v6", reason: "below-memory-minimum" });
  });
});
