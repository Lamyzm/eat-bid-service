import { describe, expect, test } from "bun:test";

import { operatorValueCheckV1Operations } from "./value-check.operations";

const schema = operatorValueCheckV1Operations.getValueCheckScore.successResponses[200].schema;
const won = (amount: string) => ({ amount, currency: "KRW" as const });
const replay = { replayWins: 3, replayAmount: won("3000000.00"), expectedWins: "2.512345" };

describe("운영자 확인 대상 성적 공개 계약", () => {
  test("성적이 아직 없으면 none 하나만 싣는다", () => {
    expect(schema.safeParse({ valueCheckTargetId: "7", asOf: "2026-12-10T01:00:00Z", score: { kind: "none" } }).success).toBe(true);
  });

  test("성적은 근거(build·계산 버전·계산 시각)와 결론 표지·영업 준비·달별 숫자를 싣고, 값을 못 낸 달은 까닭만 둔다", () => {
    const response = {
      valueCheckTargetId: "7",
      asOf: "2026-12-10T01:00:00Z",
      score: {
        kind: "scored",
        buildId: "41",
        calculationVersion: "value-check-replay-1",
        computedAt: "2026-12-10T00:55:00Z",
        verdict: { mark: "similar", months: 7, auctions: 120 },
        salesReadiness: { readiness: "not-working", multiplier: "1.03" },
        months: [
          { month: "2026-10", auctionCount: 20, actual: replay, eatbid: { state: "value", kind: "learned", modelVersion: "v1-207040fa1412", ...replay } },
          { month: "2026-11", auctionCount: 18, actual: replay, eatbid: { state: "none", reason: "not-computed" } },
        ],
      },
    };
    expect(schema.parse(response)).toEqual(response);
  });

  test("표지는 정한 넷 밖의 말을 받지 않고, 배수는 음수를 받지 않는다", () => {
    const base = { valueCheckTargetId: "7", asOf: "2026-12-10T01:00:00Z" };
    const scored = {
      kind: "scored", buildId: "41", calculationVersion: "v", computedAt: "2026-12-10T00:55:00Z",
      verdict: { mark: "same", months: 7, auctions: 120 }, salesReadiness: { readiness: "works", multiplier: "1.40" }, months: [],
    };
    expect(schema.safeParse({ ...base, score: scored }).success).toBe(false);
    expect(schema.safeParse({
      ...base,
      score: { ...scored, verdict: { mark: "beats", months: 7, auctions: 120 }, salesReadiness: { readiness: "works", multiplier: "-1.00" } },
    }).success).toBe(false);
  });
});
