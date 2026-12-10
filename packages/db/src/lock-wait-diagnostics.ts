/**
 * @module 책임: migration이 잠금 대기 시간 초과(SQLSTATE 55P03)로 실패했을 때 그 대기를 막은 세션을 별도 연결로 읽어
 * JSON 한 줄로 남기고 원래 오류를 그대로 다시 던진다. 미리 막지 않고, 재시도는 lock-retry가 이 바깥에서 한다.
 *
 * 사전 거부를 하지 않는 이유: 매시 pg_dump처럼 잠금을 쥐어도 DDL과 부딪히지 않는 세션까지 거부 사유로 세면 거짓 양성이
 * 난다. 실제로 막혔을 때 누가 막았는지만 남기면 재시도가 왜 길어졌는지 사람이 읽을 수 있다(#338).
 */
import { setTimeout as sleep } from "node:timers/promises";

import postgres from "postgres";
import { milliseconds, seconds, toMilliseconds, type ElapsedMilliseconds } from "@eatbid/domain";

export const lockTimeoutSqlState = "55P03";

/**
 * 잠금 대기 중에 표본을 뜨는 간격이다. migration의 시도당 lock_timeout(2초)보다 충분히 짧아야 대기 한 번에 여러 번 찍힌다.
 * 실패한 뒤에 읽으면 늦는다: PostgreSQL은 대기가 취소되는 순간 `pg_blocking_pids`가 빈 배열이 된다
 * (2026-12-08 postgres 16 실측: 대기 중 `[holder]`, 55P03 직후 `[]`). 그래서 대기하는 동안 찍어 두고 실패할 때 낸다.
 */
export const lockWaitSampleInterval = milliseconds(500);
const diagnosticStatementTimeout = seconds(2);
const queryHeadLength = 120;

export type LockWaitBlocker = {
  readonly pid: number;
  readonly applicationName: string | null;
  readonly userName: string | null;
  readonly state: string | null;
  // 권한이 없는 역할로 읽으면 PostgreSQL이 남의 세션 xact_start를 숨겨 null이 된다.
  readonly xactAgeSeconds: number | null;
  readonly queryHead: string | null;
};

type BlockerRow = {
  pid: number;
  application_name: string | null;
  usename: string | null;
  state: string | null;
  xact_age_seconds: number | null;
  query_head: string | null;
};

export type LockWaitDiagnosticsOptions = {
  /** migration이 쓰는 연결이다. 같은 backend에서 pid를 읽어야 그 세션의 대기를 추적할 수 있으므로 `max: 1`이어야 한다. */
  readonly migrationClient: ReturnType<typeof postgres>;
  /** 진단 전용 두 번째 연결을 연다. migration 연결은 잠금을 기다리는 중이라 같은 연결로는 읽을 수 없다. */
  readonly openDiagnosticClient: () => ReturnType<typeof postgres>;
  readonly log: (line: string) => void;
  readonly sampleInterval?: ElapsedMilliseconds;
};

export function createDiagnosticClient(databaseUrl: string): ReturnType<typeof postgres> {
  return postgres(databaseUrl, {
    max: 1,
    onnotice: () => {},
    connection: {
      application_name: "eatbid-migrator-diagnostics",
      statement_timeout: toMilliseconds(diagnosticStatementTimeout),
    },
  });
}

export function isLockTimeout(error: unknown): boolean {
  // Drizzle migrator는 driver 오류를 `cause`로 감싸 던지므로 감싼 사슬을 따라 SQLSTATE를 찾는다.
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current !== null && typeof current === "object"; depth += 1) {
    if ((current as { code?: unknown }).code === lockTimeoutSqlState) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

async function readBlockers(
  client: ReturnType<typeof postgres>,
  waitingPid: number,
): Promise<LockWaitBlocker[]> {
  const rows = await client<BlockerRow[]>`
    select
      activity.pid,
      activity.application_name,
      activity.usename,
      activity.state,
      floor(extract(epoch from clock_timestamp() - activity.xact_start))::integer as xact_age_seconds,
      left(activity.query, ${queryHeadLength}) as query_head
    from pg_stat_activity activity
    where activity.pid = any(pg_blocking_pids(${waitingPid}::integer))
    order by activity.pid
  `;
  return rows.map((row) => ({
    pid: row.pid,
    applicationName: row.application_name,
    userName: row.usename,
    state: row.state,
    xactAgeSeconds: row.xact_age_seconds,
    queryHead: row.query_head,
  }));
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * `work`가 도는 동안 migration 연결의 잠금 대기를 표본으로 떠 두고, 55P03으로 실패하면 마지막으로 본 차단 세션을 로그로 낸다.
 * 진단 자체(연결·조회·종료)가 실패해도 원래 결과나 오류를 바꾸지 않는다. 진단이 migration을 실패시키면 고치려던 것보다 나쁘다.
 */
export async function withLockWaitDiagnostics<T>(
  options: LockWaitDiagnosticsOptions,
  work: () => Promise<T>,
): Promise<T> {
  let waitingPid: number | undefined;
  try {
    const [row] = await options.migrationClient<Array<{ pid: number }>>`select pg_backend_pid() as pid`;
    waitingPid = row?.pid;
  } catch {
    waitingPid = undefined;
  }
  if (waitingPid === undefined) return work();

  let diagnosticClient: ReturnType<typeof postgres> | undefined;
  let lastBlockers: LockWaitBlocker[] = [];
  let lastDiagnosticError: string | undefined;
  let sampling = true;
  const interval: ElapsedMilliseconds = options.sampleInterval ?? lockWaitSampleInterval;

  const sampler = (async () => {
    try {
      diagnosticClient = options.openDiagnosticClient();
    } catch (error) {
      lastDiagnosticError = errorMessage(error);
      return;
    }
    while (sampling) {
      try {
        const blockers = await readBlockers(diagnosticClient, waitingPid);
        if (blockers.length > 0) lastBlockers = blockers;
      } catch (error) {
        lastDiagnosticError = errorMessage(error);
      }
      if (sampling) await sleep(toMilliseconds(interval));
    }
  })();

  const stopSampling = async () => {
    sampling = false;
    await sampler;
    await diagnosticClient?.end().catch(() => undefined);
  };

  try {
    const result = await work();
    await stopSampling();
    return result;
  } catch (error) {
    await stopSampling();
    if (isLockTimeout(error)) {
      try {
        options.log(JSON.stringify({
          level: "error",
          event: "migration_lock_timeout",
          migratorPid: waitingPid,
          blockers: lastBlockers,
          ...(lastDiagnosticError === undefined ? {} : { diagnosticError: lastDiagnosticError }),
        }));
      } catch {
        // 로그 기록 실패가 원래 오류를 가리지 않게 한다.
      }
    }
    throw error;
  }
}
