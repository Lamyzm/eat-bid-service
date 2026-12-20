import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { ResolvedPrincipal } from "../../../platform/auth/principal-reader";
import { clampSeenThrough, MarkMyResultsSeen } from "./mark-my-results-seen";
import {
  ResultSeenCursorDependencyUnavailable,
  type AdvanceResultSeenCursorInput,
  type ResultSeenCursorStore,
} from "./result-seen-cursor-repository";

const NOW = Temporal.Instant.from("2026-12-20T03:30:00Z");

const member: ResolvedPrincipal = {
  principalId: 11n,
  workspace: { workspaceId: 7n, name: "내 워크스페이스", role: "member" },
};

function recordingStore(): { readonly store: ResultSeenCursorStore; readonly calls: AdvanceResultSeenCursorInput[] } {
  const calls: AdvanceResultSeenCursorInput[] = [];
  return {
    calls,
    store: {
      advanceCursor: async (input) => {
        calls.push(input);
        return { seenThrough: input.seenThrough, updatedAt: input.now };
      },
    },
  };
}

describe("결과 확인 시각 자르기", () => {
  test("서버 시각보다 늦은 요청은 서버 시각으로 자르고 같거나 이른 요청은 그대로 둔다", () => {
    expect(clampSeenThrough(Temporal.Instant.from("2026-12-20T03:31:00Z"), NOW).equals(NOW)).toBe(true);
    expect(clampSeenThrough(NOW, NOW).equals(NOW)).toBe(true);
    const earlier = Temporal.Instant.from("2026-12-20T03:21:00Z");
    expect(clampSeenThrough(earlier, NOW).equals(earlier)).toBe(true);
  });

  test("마이크로초 아래 자리는 올리지 않고 버린다", () => {
    const requested = Temporal.Instant.from("2026-12-20T03:21:00.000000999Z");
    expect(clampSeenThrough(requested, NOW).toString()).toBe("2026-12-20T03:21:00Z");
    expect(clampSeenThrough(Temporal.Instant.from("2026-12-20T03:21:00.123456789Z"), NOW).toString())
      .toBe("2026-12-20T03:21:00.123456Z");
  });
});

describe("내 결과 확인 command", () => {
  test("세션의 principal과 그 요청의 workspace 키로만 쓰고 member도 자기 커서를 옮긴다", async () => {
    const { store, calls } = recordingStore();
    const seenThrough = Temporal.Instant.from("2026-12-20T03:21:00Z");

    const cursor = await Effect.runPromise(new MarkMyResultsSeen(store, fixedClock(NOW)).execute({ principal: member, seenThrough }));

    expect(calls).toHaveLength(1);
    expect(calls[0]!.key).toEqual({ workspaceId: 7n, principalId: 11n });
    expect(calls[0]!.seenThrough.equals(seenThrough)).toBe(true);
    expect(calls[0]!.now.equals(NOW)).toBe(true);
    expect(cursor.seenThrough.equals(seenThrough)).toBe(true);
  });

  test("서버 시각보다 늦은 요청은 저장소에 닿기 전에 서버 시각으로 잘린다", async () => {
    const { store, calls } = recordingStore();

    await Effect.runPromise(new MarkMyResultsSeen(store, fixedClock(NOW)).execute({
      principal: member,
      seenThrough: Temporal.Instant.from("2026-12-21T00:00:00Z"),
    }));

    expect(calls[0]!.seenThrough.equals(NOW)).toBe(true);
  });

  test("저장소 실패는 의존성 불가로 바꾸고 다른 결함으로 새지 않는다", async () => {
    const store: ResultSeenCursorStore = { advanceCursor: async () => { throw new Error("connection reset"); } };

    const failure = await Effect.runPromise(Effect.flip(
      new MarkMyResultsSeen(store, fixedClock(NOW)).execute({ principal: member, seenThrough: NOW }),
    ));

    expect(failure).toBeInstanceOf(ResultSeenCursorDependencyUnavailable);
  });
});
