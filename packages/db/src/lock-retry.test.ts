import { describe, expect, test } from "bun:test";
import { milliseconds, minutes, seconds, Temporal, toMilliseconds, type Clock } from "@eatbid/domain";

import {
  LockRetryDeferredPastDeadline,
  migrationLockRetryPolicy,
  withLockRetries,
  type LockRetryPolicy,
} from "./lock-retry";

/** 쉬는 만큼 시계를 앞으로 미는 가짜 시계. 실제로 기다리지 않고 마감 계산만 본다. */
function steppingClock() {
  let now = Temporal.Instant.fromEpochMilliseconds(0);
  const clock: Clock = { now: () => now };
  const wait = async (duration: ReturnType<typeof seconds>) => {
    now = now.add({ milliseconds: toMilliseconds(duration) });
  };
  return { clock, wait };
}

const lockTimeout = () => Object.assign(new Error("canceling statement due to lock timeout"), { code: "55P03" });
const policy: LockRetryPolicy = {
  retryDelay: seconds(30),
  deadline: minutes(5),
  maxAttempts: 100,
  attemptLockTimeout: seconds(2),
};

describe("잠금 재시도 정책", () => {
  test("운영 정책은 백업 31분과 그 뒤 mart 채움을 넘겨 기다리되 다음 백업 전에 멈춘다", () => {
    expect(migrationLockRetryPolicy.deadline).toBe(minutes(55));
    expect(toMilliseconds(migrationLockRetryPolicy.deadline)).toBeGreaterThan(toMilliseconds(minutes(31)));
    expect(toMilliseconds(migrationLockRetryPolicy.deadline)).toBeLessThan(toMilliseconds(minutes(60)));
    expect(migrationLockRetryPolicy.attemptLockTimeout).toBe(seconds(2));
    const attemptsWithinDeadline = toMilliseconds(migrationLockRetryPolicy.deadline)
      / (toMilliseconds(migrationLockRetryPolicy.retryDelay) + toMilliseconds(migrationLockRetryPolicy.attemptLockTimeout));
    expect(migrationLockRetryPolicy.maxAttempts).toBeGreaterThan(attemptsWithinDeadline);
  });

  test("잠금 오류 뒤 쉬었다가 다시 시도하고, 성공하면 몇 번째였는지 남긴다", async () => {
    const { clock, wait } = steppingClock();
    const lines: string[] = [];
    let calls = 0;

    const result = await withLockRetries({ policy, clock, wait, log: (line) => lines.push(line) }, async (attempt) => {
      calls += 1;
      if (attempt < 3) throw lockTimeout();
      return "applied";
    });

    expect(result).toBe("applied");
    expect(calls).toBe(3);
    expect(lines.map((line) => JSON.parse(line))).toEqual([
      { level: "warn", event: "migration_lock_retry", attempt: 1, maxAttempts: 100, elapsedSeconds: 0, deadlineSeconds: 300, nextDelaySeconds: 30 },
      { level: "warn", event: "migration_lock_retry", attempt: 2, maxAttempts: 100, elapsedSeconds: 30, deadlineSeconds: 300, nextDelaySeconds: 30 },
      { level: "info", event: "migration_lock_acquired", attempt: 3, elapsedSeconds: 60 },
    ]);
  });

  test("다음 시도를 마감 안에 끝낼 수 없으면 그 전에 멈추고 마지막 잠금 오류를 던진다", async () => {
    const { clock, wait } = steppingClock();
    const lines: string[] = [];
    let calls = 0;

    const error = await withLockRetries({ policy, clock, wait, log: (line) => lines.push(line) }, async () => {
      calls += 1;
      throw lockTimeout();
    }).then(() => undefined, (thrown: unknown) => thrown);

    expect(error).toHaveProperty("code", "55P03");
    // 0·30·…·270초에 시도한다. 270초 시도 뒤에는 30초+2초를 더하면 300초를 넘으므로 멈춘다.
    expect(calls).toBe(10);
    expect(JSON.parse(lines.at(-1)!)).toMatchObject({ level: "error", event: "migration_lock_retry_exhausted", attempt: 10, elapsedSeconds: 270 });
  });

  test("시간이 남아도 시도 횟수 상한에 닿으면 멈춘다", async () => {
    const { clock, wait } = steppingClock();
    let calls = 0;

    const error = await withLockRetries(
      { policy: { ...policy, maxAttempts: 3, retryDelay: milliseconds(1) }, clock, wait, log: () => {} },
      async () => {
        calls += 1;
        throw lockTimeout();
      },
    ).then(() => undefined, (thrown: unknown) => thrown);

    expect(error).toHaveProperty("code", "55P03");
    expect(calls).toBe(3);
  });

  test("Drizzle이 감싼 잠금 오류도 cause 사슬에서 찾아 다시 시도한다", async () => {
    const { clock, wait } = steppingClock();
    let calls = 0;

    await withLockRetries({ policy, clock, wait, log: () => {} }, async () => {
      calls += 1;
      if (calls === 1) throw new Error("Failed query: alter table", { cause: lockTimeout() });
    });

    expect(calls).toBe(2);
  });

  test("잠금이 아닌 오류는 쉬지도 다시 하지도 않고 그대로 던진다", async () => {
    const { clock, wait } = steppingClock();
    const lines: string[] = [];
    const denied = Object.assign(new Error("must be owner of table"), { code: "42501" });
    let calls = 0;

    const error = await withLockRetries({ policy, clock, wait, log: (line) => lines.push(line) }, async () => {
      calls += 1;
      throw denied;
    }).then(() => undefined, (thrown: unknown) => thrown);

    expect(error).toBe(denied);
    expect(calls).toBe(1);
    expect(lines).toEqual([]);
  });

  test("기록이 실패해도 재시도 결과를 바꾸지 않는다", async () => {
    const { clock, wait } = steppingClock();
    let calls = 0;

    const result = await withLockRetries(
      { policy, clock, wait, log: () => { throw new Error("stdout closed"); } },
      async () => {
        calls += 1;
        if (calls === 1) throw lockTimeout();
        return "applied";
      },
    );

    expect(result).toBe("applied");
  });

  test("첫 시도 전에는 백업을 묻지 않고, 잠금에 한 번 막힌 뒤에만 백업이 끝날 때까지 줄에 서지 않고 기다린다", async () => {
    const { clock, wait } = steppingClock();
    const lines: string[] = [];
    const attempts: number[] = [];
    let asked = 0;
    const backupFor = 3;

    await withLockRetries(
      {
        policy,
        clock,
        wait,
        log: (line) => lines.push(line),
        deferWhile: async () => {
          asked += 1;
          return asked <= backupFor ? "백업(pg_dump)이 표 잠금을 쥐고 있다" : null;
        },
      },
      async (attempt) => {
        attempts.push(attempt);
        if (attempt === 1) throw lockTimeout();
      },
    );

    expect(attempts).toEqual([1, 2]);
    expect(asked).toBe(backupFor + 1);
    expect(lines.map((line) => JSON.parse(line).event)).toEqual([
      "migration_lock_retry",
      "migration_deferred",
      "migration_deferred",
      "migration_deferred",
      "migration_lock_acquired",
    ]);
  });

  test("백업이 마감까지 끝나지 않으면 더 시도하지 않고 마감 초과로 실패한다", async () => {
    const { clock, wait } = steppingClock();
    const lines: string[] = [];
    let calls = 0;

    const error = await withLockRetries(
      { policy, clock, wait, log: (line) => lines.push(line), deferWhile: async () => "백업(pg_dump)이 표 잠금을 쥐고 있다" },
      async () => {
        calls += 1;
        throw lockTimeout();
      },
    ).then(() => undefined, (thrown: unknown) => thrown);

    expect(error).toBeInstanceOf(LockRetryDeferredPastDeadline);
    expect(calls).toBe(1);
    expect(JSON.parse(lines.at(-1)!)).toMatchObject({ level: "error", event: "migration_lock_retry_exhausted" });
  });

  test("백업 여부를 묻다 실패하면 미루지 않고 그대로 다시 시도한다", async () => {
    const { clock, wait } = steppingClock();
    let calls = 0;

    await withLockRetries(
      { policy, clock, wait, log: () => {}, deferWhile: async () => { throw new Error("permission denied"); } },
      async () => {
        calls += 1;
        if (calls === 1) throw lockTimeout();
      },
    );

    expect(calls).toBe(2);
  });
});
