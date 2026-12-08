import { describe, expect, test } from "bun:test";
import { Effect } from "effect";
import { fixedClock, Temporal } from "@eatbid/domain";

import type { AssignAuctionAmount, AuctionAmountAssignment } from "./assign-auction-amount";
import { CheckAuctionAmountAccess, type AuctionAmountAccess } from "./auction-amount-access";
import type { SeatAssignmentStore } from "./seat-assignment-store";

const clock = fixedClock(Temporal.Instant.from("2026-12-06T05:00:00Z"));

function store(holds: boolean | "broken", asked: unknown[] = []): SeatAssignmentStore {
  return {
    holdsActiveSeat: async (input) => {
      asked.push(input);
      if (holds === "broken") throw new Error("자리 표를 읽지 못했다");
      return holds;
    },
    readBasis: async () => { throw new Error("판정은 배정 use case가 한다"); },
    readCurrent: async () => null,
    take: async () => undefined,
    handOver: async () => undefined,
    vacate: async () => undefined,
  };
}

function assign(byAuction: ReadonlyMap<bigint, AuctionAmountAssignment>, assigned: bigint[] = []): Pick<AssignAuctionAmount, "execute"> {
  return {
    execute: ({ auctionAttemptId }) => {
      assigned.push(auctionAttemptId);
      return Effect.succeed(byAuction.get(auctionAttemptId) ?? { kind: "unavailable" });
    },
  };
}

describe("공고 금액 배정 판정", () => {
  test("내 워크스페이스가 맡은 공고만 받고, 다른 곳이 맡았거나 공고 사정으로 못 맡은 공고는 까닭과 함께 막는다", async () => {
    const check = new CheckAuctionAmountAccess(store(true), assign(new Map<bigint, AuctionAmountAssignment>([
      [1n, { kind: "assigned", workspaceId: 4n, marketSeatId: 31n }],
      [2n, { kind: "assigned", workspaceId: 9n, marketSeatId: 32n }],
      [3n, { kind: "unassigned", reason: "no-item" }],
      [4n, { kind: "unassigned", reason: "not-found" }],
      [5n, { kind: "unavailable" }],
    ])), clock);
    const access = await check.forWorkspace({ workspaceId: 4n, auctionAttemptIds: [1n, 2n, 3n, 4n, 5n] });
    expect([...access.entries()]).toEqual(([
      [1n, { kind: "granted", marketSeatId: 31n }],
      [2n, { kind: "withheld", reason: "other-workspace" }],
      [3n, { kind: "withheld", reason: "no-item" }],
      // 열린 목록에서 고른 공고가 판정 순간 사라졌으면 받을 근거가 없다.
      [4n, { kind: "withheld", reason: "unavailable" }],
      [5n, { kind: "withheld", reason: "unavailable" }],
    ] satisfies [bigint, AuctionAmountAccess][]).sort(([left], [right]) => (left as bigint) < (right as bigint) ? -1 : 1));
  });

  test("활성 자리가 하나도 없는 워크스페이스는 공고마다 배정하지 않고 모두 자리 없음이다", async () => {
    const assigned: bigint[] = [];
    const asked: unknown[] = [];
    const check = new CheckAuctionAmountAccess(store(false, asked), assign(new Map(), assigned), clock);
    const access = await check.forWorkspace({ workspaceId: 4n, auctionAttemptIds: [1n, 2n] });
    expect([...access.values()]).toEqual([{ kind: "withheld", reason: "no-seat" }, { kind: "withheld", reason: "no-seat" }]);
    expect(assigned).toEqual([]);
    expect(asked).toEqual([{ workspaceId: 4n, at: clock.now() }]);
  });

  test("자리 표를 읽지 못하면 받을 수 있다고 추측하지 않고 모두 판정 실패로 막는다", async () => {
    const assigned: bigint[] = [];
    const check = new CheckAuctionAmountAccess(store("broken"), assign(new Map(), assigned), clock);
    const access = await check.forWorkspace({ workspaceId: 4n, auctionAttemptIds: [1n] });
    expect(access.get(1n)).toEqual({ kind: "withheld", reason: "unavailable" });
    expect(assigned).toEqual([]);
  });

  test("같은 공고를 두 번 물어도 한 번만 배정하고, 빈 목록은 자리 표도 읽지 않는다", async () => {
    const assigned: bigint[] = [];
    const asked: unknown[] = [];
    const check = new CheckAuctionAmountAccess(
      store(true, asked),
      assign(new Map([[1n, { kind: "assigned", workspaceId: 4n, marketSeatId: 31n } as const]]), assigned),
      clock,
    );
    expect((await check.forWorkspace({ workspaceId: 4n, auctionAttemptIds: [1n, 1n] })).size).toBe(1);
    expect(assigned).toEqual([1n]);
    expect((await check.forWorkspace({ workspaceId: 4n, auctionAttemptIds: [] })).size).toBe(0);
    expect(asked).toHaveLength(1);
  });
});
