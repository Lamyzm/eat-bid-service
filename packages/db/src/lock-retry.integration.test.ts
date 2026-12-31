import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { drizzle } from "drizzle-orm/postgres-js";
import { migrate as drizzleMigrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { milliseconds, seconds } from "@eatbid/domain";

import { backupHoldingLocksSql, withLockRetries, type LockRetryPolicy } from "./lock-retry";
import { migrationClientOptions } from "./migrate";

// 서버 통합 검사와 같은 고정 이미지다. 잠금 줄·트랜잭션 되감기는 실제 PostgreSQL만 증명할 수 있다.
const postgresImage = "postgres:16-alpine@sha256:20edbde7749f822887a1a022ad526fde0a47d6b2be9a8364433605cf65099416";
const containerName = `eatbid-lock-retry-${process.pid}`;
const attemptLockTimeout = milliseconds(300);
let databaseUrl = "";
let owner: ReturnType<typeof postgres>;
const folders: string[] = [];

async function docker(...args: string[]): Promise<string> {
  const child = Bun.spawn(["docker", ...args], { stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  if (exitCode !== 0) throw new Error(`docker ${args[0]} failed: ${stderr.trim()}`);
  return stdout.trim();
}

beforeAll(async () => {
  await docker(
    "run", "-d", "--rm", "--name", containerName,
    "-e", "POSTGRES_USER=eatbid", "-e", "POSTGRES_PASSWORD=eatbid", "-e", "POSTGRES_DB=eatbid",
    "-p", "127.0.0.1::5432", postgresImage,
  );
  const port = (await docker("port", containerName, "5432/tcp")).split("\n")[0]!.split(":").at(-1);
  databaseUrl = `postgres://eatbid:eatbid@127.0.0.1:${port}/eatbid`;
  for (let attempt = 0; ; attempt += 1) {
    try {
      owner = postgres(databaseUrl, { max: 1, onnotice: () => {} });
      await owner`select 1`;
      break;
    } catch (error) {
      await owner?.end().catch(() => undefined);
      if (attempt >= 60) throw error;
      await Bun.sleep(500);
    }
  }
}, 120_000);

afterAll(async () => {
  await owner?.end().catch(() => undefined);
  await docker("rm", "--force", "--volumes", containerName).catch(() => undefined);
  for (const folder of folders) rmSync(folder, { recursive: true, force: true });
});

beforeEach(async () => {
  await owner.unsafe(`
    drop schema if exists drizzle cascade;
    drop table if exists seed_target, lock_target;
    create table lock_target (value integer not null);
  `);
});

/**
 * 대기 마이그레이션 둘을 만든다. 첫째는 새 표에 행을 넣고 둘째는 잠긴 표를 고친다 — 둘째가 잠금을 못 얻으면 첫째까지
 * 되감겨야 한다(Drizzle은 대기분 전부를 한 트랜잭션으로 적용한다).
 */
function migrationFolder(second: string): string {
  const folder = mkdtempSync(join(tmpdir(), "eatbid-lock-retry-"));
  folders.push(folder);
  const write = (name: string, sql: string) => {
    mkdirSync(join(folder, name));
    writeFileSync(join(folder, name, "migration.sql"), sql);
  };
  write("20990101000000_seed_target", "create table seed_target (id integer primary key);--> statement-breakpoint\ninsert into seed_target (id) values (1);");
  write("20990101000100_lock_target_column", second);
  return folder;
}

/** pg_dump처럼 거래 안에서 표에 ACCESS SHARE를 쥔다. 읽기만 하지만 ALTER(ACCESS EXCLUSIVE)와는 부딪힌다. */
async function holdAccessShare(applicationName: string) {
  const holder = postgres(databaseUrl, { max: 1, onnotice: () => {}, connection: { application_name: applicationName } });
  const reserved = await holder.reserve();
  await reserved`begin`;
  await reserved`lock table lock_target in access share mode`;
  return async () => {
    await reserved`rollback`;
    reserved.release();
    await holder.end();
  };
}

async function runMigrations(folder: string, policy: LockRetryPolicy, onAttempt: (attempt: number) => void) {
  const client = postgres(databaseUrl, {
    ...migrationClientOptions,
    onnotice: () => {},
    connection: { ...migrationClientOptions.connection, lock_timeout: attemptLockTimeout },
  });
  const lines: string[] = [];
  try {
    const deferWhile = async () => {
      const [row] = await client.unsafe<Array<{ holding: boolean }>>(backupHoldingLocksSql);
      return row?.holding ? "백업(pg_dump)이 표 잠금을 쥐고 있다" : null;
    };
    await withLockRetries({ policy, log: (line) => lines.push(line), deferWhile }, async (attempt) => {
      onAttempt(attempt);
      const result = await drizzleMigrate(drizzle({ client }), { migrationsFolder: folder });
      if (result) throw new Error(`Drizzle migrator initialization failed: ${result.exitCode}`);
    });
    return { lines, error: undefined as unknown };
  } catch (error) {
    return { lines, error };
  } finally {
    await client.end();
  }
}

/** Drizzle은 driver 오류를 `cause`로 감싸므로 사슬을 따라 SQLSTATE를 찾는다. */
function sqlState(error: unknown): unknown {
  let current: unknown = error;
  while (current !== null && typeof current === "object") {
    if ("code" in current) return (current as { code: unknown }).code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

const quickPolicy = (deadline: ReturnType<typeof seconds>): LockRetryPolicy => ({
  retryDelay: milliseconds(200),
  deadline,
  maxAttempts: 50,
  attemptLockTimeout,
});

describe("migration 잠금 재시도 (실제 PostgreSQL)", () => {
  test("백업이 표를 쥔 동안은 한 번 막힌 뒤 잠금 줄에 서지 않고 기다렸다가, 놓으면 대기 마이그레이션 전부를 한 번만 적용한다", async () => {
    const release = await holdAccessShare("pg_dump");
    const releaseTimer = setTimeout(() => void release(), 1_500);
    const attempts: number[] = [];

    const { lines, error } = await runMigrations(
      migrationFolder("alter table lock_target add column note text;"),
      quickPolicy(seconds(20)),
      (attempt) => attempts.push(attempt),
    );
    clearTimeout(releaseTimer);

    expect(error).toBeUndefined();
    // 첫 시도만 잠금 줄에 섰고, 그 뒤로는 pg_dump가 놓을 때까지 묻기만 했다.
    expect(attempts).toEqual([1, 2]);
    const events = lines.map((line) => JSON.parse(line));
    expect(events[0]).toMatchObject({ event: "migration_lock_retry", attempt: 1 });
    expect(events.filter((event) => event.event === "migration_deferred").length).toBeGreaterThan(0);
    expect(events.at(-1)).toMatchObject({ event: "migration_lock_acquired", attempt: 2 });
    // 실패한 시도가 첫째 마이그레이션의 insert를 남겼다면 행이 여럿이거나 journal이 어긋난다.
    expect(await owner`select id from seed_target`).toEqual([{ id: 1 }]);
    expect((await owner`select name from drizzle.__drizzle_migrations order by id`).map((row) => row.name)).toEqual([
      "20990101000000_seed_target",
      "20990101000100_lock_target_column",
    ]);
    expect(await owner`select column_name from information_schema.columns where table_name = 'lock_target' and column_name = 'note'`).toHaveLength(1);
  }, 60_000);

  test("백업이 아닌 거래가 표를 쥐면 되감고 다시 시도하다가, 놓으면 적용한다", async () => {
    const release = await holdAccessShare("replay-writer");
    const releaseTimer = setTimeout(() => void release(), 1_500);
    const attempts: number[] = [];

    const { lines, error } = await runMigrations(
      migrationFolder("alter table lock_target add column note text;"),
      quickPolicy(seconds(20)),
      (attempt) => attempts.push(attempt),
    );
    clearTimeout(releaseTimer);

    expect(error).toBeUndefined();
    expect(attempts.length).toBeGreaterThan(2);
    const events = lines.map((line) => JSON.parse(line));
    expect(events.slice(0, -1).every((event) => event.event === "migration_lock_retry" && event.level === "warn")).toBe(true);
    expect(events.at(-1)).toMatchObject({ event: "migration_lock_acquired", attempt: attempts.length });
    expect(await owner`select id from seed_target`).toEqual([{ id: 1 }]);
  }, 60_000);

  test("새 표만 만드는 마이그레이션은 백업 중에도 기다리지 않고 바로 적용한다", async () => {
    const release = await holdAccessShare("pg_dump");
    const attempts: number[] = [];
    let result;
    try {
      result = await runMigrations(
        migrationFolder("create table other_target (id integer);"),
        quickPolicy(seconds(20)),
        (attempt) => attempts.push(attempt),
      );
    } finally {
      await release();
      await owner`drop table if exists other_target`;
    }

    expect(result.error).toBeUndefined();
    expect(attempts).toEqual([1]);
    expect(result.lines).toEqual([]);
  }, 60_000);

  test("마감까지 잠금이 풀리지 않으면 마지막 잠금 오류로 실패하고 아무것도 적용하지 않는다", async () => {
    const release = await holdAccessShare("replay-writer");
    let result;
    const attempts: number[] = [];
    try {
      result = await runMigrations(
        migrationFolder("alter table lock_target add column note text;"),
        quickPolicy(seconds(2)),
        (attempt) => attempts.push(attempt),
      );
    } finally {
      await release();
    }

    expect(sqlState(result.error)).toBe("55P03");
    expect(attempts.length).toBeGreaterThan(1);
    const events = result.lines.map((line) => JSON.parse(line));
    expect(events.at(-1)).toMatchObject({ level: "error", event: "migration_lock_retry_exhausted", attempt: attempts.length });
    expect(await owner`select to_regclass('seed_target') as present`).toEqual([{ present: null }]);
    expect(await owner`select count(*)::int as applied from drizzle.__drizzle_migrations`).toEqual([{ applied: 0 }]);
  }, 60_000);

  test("잠금이 아닌 오류는 다시 시도하지 않고 첫 시도에서 그대로 실패한다", async () => {
    const attempts: number[] = [];

    const { lines, error } = await runMigrations(
      migrationFolder("alter table lock_target add column note no_such_type;"),
      quickPolicy(seconds(20)),
      (attempt) => attempts.push(attempt),
    );

    expect(attempts).toEqual([1]);
    expect(lines).toEqual([]);
    expect(sqlState(error)).toBe("42704");
    expect(await owner`select to_regclass('seed_target') as present`).toEqual([{ present: null }]);
  }, 60_000);
});
