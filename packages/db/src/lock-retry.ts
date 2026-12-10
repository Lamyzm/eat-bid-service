/**
 * @module 책임: migration 한 번을 짧은 잠금 대기로 시도하고, 잠금을 못 얻어(SQLSTATE 55P03) 실패하면 쉬었다가 처음부터 다시
 * 시도하는 재시도 정책과 그 시도 기록을 소유한다. 무엇을 적용할지는 모르고, 다시 불러도 안전한 작업만 받는다.
 *
 * 왜 처음부터 다시 해도 되는가: Drizzle migrator는 대기 마이그레이션 전부를 한 트랜잭션으로 적용하고 시도할 때마다 journal을
 * 다시 읽는다. 55P03이면 그 트랜잭션이 통째로 되감겨 DB는 시도 전과 같다. GitLab `with_lock_retries`와 strong_migrations
 * `lock_timeout_retries`가 트랜잭션 마이그레이션을 같은 방식(전체 재시도)으로 다룬다.
 *
 * 왜 잠금 오류만 다시 하는가: 잠금 대기는 남이 표를 쥔 시간의 문제라 기다리면 풀린다. 문법·권한·제약 위반·statement timeout은
 * 기다려도 같은 결과가 나오므로 즉시 실패해 사람에게 보여야 한다.
 */
import { setTimeout as sleep } from "node:timers/promises";

import { minutes, seconds, systemClock, toMilliseconds, type Clock, type ElapsedMilliseconds } from "@eatbid/domain";

import { isLockTimeout } from "./lock-wait-diagnostics.js";

export type LockRetryPolicy = {
  /** 시도 사이에 쉬는 시간. 기다리는 동안은 잠금 줄에 서지 않으므로 남의 질의를 막지 않는다. */
  readonly retryDelay: ElapsedMilliseconds;
  /** 첫 시도부터 이 시간이 지나면 더 시도하지 않는다. 다음 시도를 마칠 여유가 없으면 그 전에 멈춘다. */
  readonly deadline: ElapsedMilliseconds;
  /** 시간과 별개로 둔 시도 횟수 상한. 시계가 틀려도 무한히 돌지 않게 한다. */
  readonly maxAttempts: number;
  /** 한 시도가 잠금 하나를 기다리는 최대 시간. 연결의 `lock_timeout`과 같은 값이며 마감 계산에만 쓴다. */
  readonly attemptLockTimeout: ElapsedMilliseconds;
};

/**
 * 운영 migration Job의 정책이다.
 *
 * - 시도당 잠금 대기 2초: 기다리는 ALTER 뒤로 같은 표의 다른 질의가 줄을 서므로, 시도 하나가 화면 읽기를 막는 시간이 웹 예산
 *   3초 안에 들게 한다(PostgreSQL `lock_timeout`은 잠금 하나를 얻으려는 시도마다 따로 적용된다).
 * - 30초 쉬기: 막는 시간(2초)보다 충분히 길게 쉬어 잠금 줄이 비는 틈을 앱에 돌려준다. GitLab도 시간 대부분을 쉬는 데 쓴다.
 * - 마감 55분: 매시 :05에 시작하는 pg_dump가 모든 표에 ACCESS SHARE를 약 31분 쥔다(2026-12-08 실측 30분). 동기화가
 *   백업 시작 직후에 걸려도 끝날 때까지 기다리고, 07·12·16·20시 :40 mart 채움(최장 13~15분 거래)이 백업 바로 뒤에 이어져도
 *   :55 언저리까지 기다린다. 그다음 백업(:05)과 겹치기 전에 끝나도록 한 시간 안쪽으로 둔다. GitLab 기본은 40분이다.
 * - 시도 120회: 55분 / (30초 + 2초) ≈ 103회 위에 둔 안전 상한이다.
 */
export const migrationLockRetryPolicy: LockRetryPolicy = {
  retryDelay: seconds(30),
  deadline: minutes(55),
  maxAttempts: 120,
  attemptLockTimeout: seconds(2),
};

export type LockRetryOptions = {
  readonly policy: LockRetryPolicy;
  readonly log: (line: string) => void;
  readonly clock?: Clock;
  readonly wait?: (duration: ElapsedMilliseconds) => Promise<void>;
  /**
   * 잠금에 한 번 막힌 뒤 다음 시도 전에 묻는다. 이유를 돌려주면 잠금 줄에 서지 않고 쉬었다가 다시 묻는다. 시도 횟수에는 세지 않지만 마감에는 센다.
   * 백업(pg_dump)이 모든 표에 ACCESS SHARE를 쥔 동안에는 시도해 봐야 2초씩 남의 질의만 막고 실패하므로 아예 줄에 서지 않는다.
   * 묻기 자체가 실패하면 미루지 않는다. 진단이 migration을 멈추면 고치려던 것보다 나쁘다.
   */
  readonly deferWhile?: () => Promise<string | null>;
};

export class LockRetryDeferredPastDeadline extends Error {
  constructor(reason: string, elapsedSeconds: number) {
    super(`migration을 마감까지 시작하지 못했다(${elapsedSeconds}초 동안 ${reason}). 잠금 대기 오류와 같게 다룬다.`);
    this.name = "LockRetryDeferredPastDeadline";
  }
}

function elapsedSince(clock: Clock, startedAt: ReturnType<Clock["now"]>): number {
  return clock.now().epochMilliseconds - startedAt.epochMilliseconds;
}

/**
 * 지금 백업(pg_dump)이 표 잠금을 쥐고 있는지 본다. migrator처럼 권한이 낮은 역할도 남의 세션 `application_name`과 `pg_locks`는
 * 읽을 수 있다(2026-12-10 postgres 16 실측: 다른 역할 세션의 state·query는 NULL이지만 application_name은 보인다). pg_dump는
 * libpq 기본값으로 `application_name = 'pg_dump'`를 단다(우리 백업은 바꾸지 않는다, infra/base/workflows/db-backup.yaml).
 */
export const backupHoldingLocksSql = `
  select exists (
    select 1
    from pg_stat_activity activity
    join pg_locks lock on lock.pid = activity.pid
    where activity.application_name = 'pg_dump'
      and lock.locktype = 'relation'
      and lock.granted
  ) as holding
`;

/**
 * `attempt`를 잠금 실패가 나지 않을 때까지 정책 안에서 다시 부른다. 시도마다 JSON 한 줄을 남기고, 상한에 닿으면 마지막 잠금
 * 오류를 그대로 던진다. 잠금이 아닌 오류는 첫 번째에 그대로 던진다.
 */
export async function withLockRetries<T>(
  options: LockRetryOptions,
  attempt: (attemptNumber: number) => Promise<T>,
): Promise<T> {
  const clock = options.clock ?? systemClock;
  const wait = options.wait ?? (async (duration) => {
    await sleep(toMilliseconds(duration));
  });
  const { policy } = options;
  const startedAt = clock.now();
  const emit = (fields: Record<string, unknown>) => {
    try {
      options.log(JSON.stringify(fields));
    } catch {
      // 기록 실패가 migration 결과를 바꾸지 않게 한다.
    }
  };

  const nextAttemptFits = () => elapsedSince(clock, startedAt) + toMilliseconds(policy.retryDelay)
    + toMilliseconds(policy.attemptLockTimeout) <= toMilliseconds(policy.deadline);
  const deferral = async (): Promise<string | null> => {
    try {
      return (await options.deferWhile?.()) ?? null;
    } catch {
      return null;
    }
  };

  for (let attemptNumber = 1; ; attemptNumber += 1) {
    // 첫 시도는 묻지 않는다. 새 표만 만드는 마이그레이션은 pg_dump와 부딪히지 않으므로 백업 내내 기다릴 이유가 없다.
    // 한 번 잠금에 막힌 뒤에만 백업이 끝나기를 기다린다.
    for (let reason = attemptNumber > 1 ? await deferral() : null; reason !== null; reason = await deferral()) {
      const elapsedSeconds = Math.round(elapsedSince(clock, startedAt) / 1_000);
      if (!nextAttemptFits()) {
        emit({ level: "error", event: "migration_lock_retry_exhausted", attempt: attemptNumber - 1, deferredBy: reason, elapsedSeconds });
        throw new LockRetryDeferredPastDeadline(reason, elapsedSeconds);
      }
      emit({
        level: "info",
        event: "migration_deferred",
        reason,
        elapsedSeconds,
        deadlineSeconds: Math.round(toMilliseconds(policy.deadline) / 1_000),
        nextDelaySeconds: Math.round(toMilliseconds(policy.retryDelay) / 1_000),
      });
      await wait(policy.retryDelay);
    }
    try {
      const result = await attempt(attemptNumber);
      if (attemptNumber > 1) {
        emit({
          level: "info",
          event: "migration_lock_acquired",
          attempt: attemptNumber,
          elapsedSeconds: Math.round(elapsedSince(clock, startedAt) / 1_000),
        });
      }
      return result;
    } catch (error) {
      if (!isLockTimeout(error)) throw error;
      const elapsed = elapsedSince(clock, startedAt);
      const exhausted = attemptNumber >= policy.maxAttempts || !nextAttemptFits();
      emit({
        level: exhausted ? "error" : "warn",
        event: exhausted ? "migration_lock_retry_exhausted" : "migration_lock_retry",
        attempt: attemptNumber,
        maxAttempts: policy.maxAttempts,
        elapsedSeconds: Math.round(elapsed / 1_000),
        deadlineSeconds: Math.round(toMilliseconds(policy.deadline) / 1_000),
        ...(exhausted ? {} : { nextDelaySeconds: Math.round(toMilliseconds(policy.retryDelay) / 1_000) }),
      });
      if (exhausted) throw error;
      await wait(policy.retryDelay);
    }
  }
}
