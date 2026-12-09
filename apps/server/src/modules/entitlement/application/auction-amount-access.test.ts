import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";

import type { AccountPassReader } from "./account-pass-store";
import { CheckAuctionAmountAccess } from "./auction-amount-access";

const clock = fixedClock(Temporal.Instant.from("2026-12-06T05:00:00Z"));

function passes(holds: boolean | "broken", asked: unknown[] = []): AccountPassReader {
  return {
    holdsActivePass: async (input) => {
      asked.push(input);
      if (holds === "broken") throw new Error("이용권 표를 읽지 못했다");
      return holds;
    },
  };
}

describe("계정 이용권 금액 판정", () => {
  test("이용권이 있는 계정은 물은 공고 전부를 받고, 조회 시각으로 한 번만 묻는다", async () => {
    const asked: unknown[] = [];
    const access = await new CheckAuctionAmountAccess(passes(true, asked), clock)
      .forWorkspace({ workspaceId: 4n, auctionAttemptIds: [1n, 2n, 1n] });
    expect([...access.entries()]).toEqual([[1n, { kind: "granted" }], [2n, { kind: "granted" }]]);
    expect(asked).toEqual([{ workspaceId: 4n, at: clock.now() }]);
  });

  test("이용권이 없는 계정은 모든 공고가 옛 응답 낱말 no-seat로 막힌다", async () => {
    const access = await new CheckAuctionAmountAccess(passes(false), clock).forWorkspace({ workspaceId: 4n, auctionAttemptIds: [1n, 2n] });
    expect([...access.values()]).toEqual([{ kind: "withheld", reason: "no-seat" }, { kind: "withheld", reason: "no-seat" }]);
  });

  test("이용권 표를 읽지 못하면 받을 수 있다고 추측하지 않고 모두 판정 실패로 막는다", async () => {
    const access = await new CheckAuctionAmountAccess(passes("broken"), clock).forWorkspace({ workspaceId: 4n, auctionAttemptIds: [1n] });
    expect(access.get(1n)).toEqual({ kind: "withheld", reason: "unavailable" });
  });

  test("빈 공고 목록은 이용권 표를 읽지 않는다", async () => {
    const asked: unknown[] = [];
    const access = await new CheckAuctionAmountAccess(passes(true, asked), clock).forWorkspace({ workspaceId: 4n, auctionAttemptIds: [] });
    expect(access.size).toBe(0);
    expect(asked).toEqual([]);
  });
});
