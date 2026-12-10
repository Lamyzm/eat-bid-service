import { afterAll, describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import { KNOWN_CONSTRAINTS } from "../platform/database/postgres-failure";

const constraintDatabase = disposableDatabase({
  task: "postgres-constraints-571",
  migrationApplyCount: 1,
  seed: async () => {},
});

afterAll(async () => {
  await constraintDatabase.expectOwnedContainersCleanedUp();
});

const sourceRoot = path.resolve(import.meta.dir, "..");

/** production 서버 파일의 `on conflict on constraint <이름>`을 모두 모은다. 이 이름이 틀리면 질의가 그 자리에서 실패한다. */
function onConflictConstraints(): ReadonlySet<string> {
  const names = new Set<string>();
  for (const entry of readdirSync(sourceRoot, { recursive: true })) {
    const file = entry.toString().replaceAll("\\", "/");
    if (!file.endsWith(".ts") || /\.(?:test|spec)\.ts$/u.test(file) || file.includes("__fixtures__/")) continue;
    const source = readFileSync(path.join(sourceRoot, file), "utf8");
    for (const match of source.matchAll(/on\s+conflict\s+on\s+constraint\s+"?([a-z0-9_]+)"?/giu)) names.add(match[1]!);
  }
  return names;
}

describe("코드가 이름으로 기대는 DB 제약(#571, 가이드 B10a)", () => {
  test("KNOWN_CONSTRAINTS와 on conflict 제약 이름이 마이그레이션을 적용한 DB에 모두 있다", async () => {
    await constraintDatabase.withDatabase(async ({ owner }) => {
      const rows = await owner<{ conname: string }[]>`
        select constraint_row.conname
          from pg_constraint constraint_row
          join pg_namespace namespace on namespace.oid = constraint_row.connamespace
         where namespace.nspname in ('app', 'core', 'mart', 'ingest')
      `;
      const present = new Set(rows.map((row) => row.conname));
      const expected = [...new Set([...Object.values(KNOWN_CONSTRAINTS), ...onConflictConstraints()])].sort();
      // 이름이 DB에 없으면 23505·23P01 판정이 조용히 "모르는 위반"이 되고, on conflict는 질의 자체가 실패한다.
      expect(expected.filter((name) => !present.has(name))).toEqual([]);
    });
  }, 180_000);

  test("on conflict로 기대는 제약은 모두 KNOWN_CONSTRAINTS 목록에 올라 있다", () => {
    const known = new Set<string>(Object.values(KNOWN_CONSTRAINTS));
    expect([...onConflictConstraints()].filter((name) => !known.has(name))).toEqual([]);
  });
});
