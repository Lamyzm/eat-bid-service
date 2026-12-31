import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import postgres from "postgres";
import { milliseconds } from "@eatbid/domain";

import {
  createDiagnosticClient,
  isLockTimeout,
  withLockWaitDiagnostics,
} from "./lock-wait-diagnostics";
import { createMigrationClient } from "./migrate";

// 서버 통합 검사와 같은 고정 이미지다. 잠금 대기·pg_blocking_pids 동작은 실제 PostgreSQL만 증명할 수 있다.
const postgresImage = "postgres:16-alpine@sha256:20edbde7749f822887a1a022ad526fde0a47d6b2be9a8364433605cf65099416";
const containerName = `eatbid-lock-diagnostics-${process.pid}`;
let databaseUrl = "";
let owner: ReturnType<typeof postgres>;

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
  await owner`create table lock_target (value integer not null)`;
}, 120_000);

afterAll(async () => {
  await owner?.end().catch(() => undefined);
  await docker("rm", "--force", "--volumes", containerName).catch(() => undefined);
});

/** 쓰는 거래 하나가 표에 RowExclusive를 쥔 채 열려 있는 상태를 만든다. 운영의 재처리 반영 거래와 같은 잠금이다. */
async function holdRowExclusive() {
  const holder = postgres(databaseUrl, { max: 1, onnotice: () => {}, connection: { application_name: "replay-writer" } });
  const reserved = await holder.reserve();
  await reserved`begin`;
  await reserved`insert into lock_target (value) values (1)`;
  return async () => {
    await reserved`rollback`;
    reserved.release();
    await holder.end();
  };
}

describe("migration 잠금 대기 진단 (실제 PostgreSQL)", () => {
  test("쓰는 거래가 표를 쥐고 있으면 lock_timeout으로 실패하고 막은 세션을 JSON 한 줄로 남긴 뒤 원래 오류를 던진다", async () => {
    const release = await holdRowExclusive();
    const migrationClient = createMigrationClient(databaseUrl);
    const lines: string[] = [];
    let thrown: unknown;
    try {
      await withLockWaitDiagnostics(
        {
          migrationClient,
          openDiagnosticClient: () => createDiagnosticClient(databaseUrl),
          log: (line) => lines.push(line),
          sampleInterval: milliseconds(200),
        },
        () => migrationClient.begin(async (tx) => {
          await tx`create index lock_target_value_idx on lock_target (value)`;
        }),
      );
    } catch (error) {
      thrown = error;
    } finally {
      await release();
      await migrationClient.end();
    }

    expect(thrown).toHaveProperty("code", "55P03");
    expect(lines).toHaveLength(1);
    const logged = JSON.parse(lines[0]!);
    expect(logged).toMatchObject({ level: "error", event: "migration_lock_timeout" });
    expect(logged.migratorPid).toBeNumber();
    expect(logged.blockers).toHaveLength(1);
    expect(logged.blockers[0]).toMatchObject({
      applicationName: "replay-writer",
      userName: "eatbid",
      state: "idle in transaction",
      queryHead: "insert into lock_target (value) values (1)",
    });
    expect(logged.blockers[0].pid).toBeNumber();
    expect(logged.blockers[0].xactAgeSeconds).toBeGreaterThanOrEqual(0);
    expect(logged).not.toHaveProperty("diagnosticError");
  }, 30_000);

  test("진단 연결을 열 수 없어도 원래 lock_timeout 오류를 그대로 던지고 진단 실패만 덧붙인다", async () => {
    const release = await holdRowExclusive();
    const migrationClient = createMigrationClient(databaseUrl);
    const lines: string[] = [];
    let thrown: unknown;
    try {
      await withLockWaitDiagnostics(
        {
          migrationClient,
          openDiagnosticClient: () => {
            throw new Error("diagnostic connection refused");
          },
          log: (line) => lines.push(line),
        },
        () => migrationClient.begin(async (tx) => {
          await tx`create index lock_target_value_idx on lock_target (value)`;
        }),
      );
    } catch (error) {
      thrown = error;
    } finally {
      await release();
      await migrationClient.end();
    }

    expect(isLockTimeout(thrown)).toBe(true);
    expect(JSON.parse(lines[0]!)).toMatchObject({
      event: "migration_lock_timeout",
      blockers: [],
      diagnosticError: "diagnostic connection refused",
    });
  }, 30_000);

  test("막는 세션이 없으면 migration이 끝나고 진단 로그를 남기지 않는다", async () => {
    const migrationClient = createMigrationClient(databaseUrl);
    const lines: string[] = [];
    try {
      const result = await withLockWaitDiagnostics(
        {
          migrationClient,
          openDiagnosticClient: () => createDiagnosticClient(databaseUrl),
          log: (line) => lines.push(line),
        },
        async () => {
          await migrationClient`create index lock_target_free_idx on lock_target (value)`;
          return "applied";
        },
      );
      expect(result).toBe("applied");
    } finally {
      await migrationClient.end();
    }
    expect(lines).toEqual([]);
  }, 30_000);
});

describe("lock_timeout 판별", () => {
  test("Drizzle이 cause로 감싼 55P03도 잠금 대기 실패로 본다", () => {
    const driverError = Object.assign(new Error("canceling statement due to lock timeout"), { code: "55P03" });
    expect(isLockTimeout(new Error("Failed query", { cause: driverError }))).toBe(true);
    expect(isLockTimeout(Object.assign(new Error("statement timeout"), { code: "57014" }))).toBe(false);
    expect(isLockTimeout("55P03")).toBe(false);
  });
});
