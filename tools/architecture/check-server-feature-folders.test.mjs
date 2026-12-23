import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { inspectFeatureFolders } from "./server-boundaries/feature-folders.mjs";
import { PROBLEM_FILTER_PATH } from "./server-boundaries/problem-codes.mjs";

const CHECKER = fileURLToPath(new URL("./check-server-boundaries.mjs", import.meta.url));
const LIST = "tools/architecture/server-boundaries/folder-baseline.json";
const MODULE = "apps/server/src/modules/procurement";
/** 같은 CLI가 부르는 오류 code 검사는 이 파일이 없으면 던진다. 실제 필터를 그대로 둔다. */
const PROBLEM_FILTER = readFileSync(new URL(`../../${PROBLEM_FILTER_PATH}`, import.meta.url), "utf8");

function write(root, files) {
  for (const [name, source] of Object.entries(files)) {
    const file = path.join(root, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, source);
  }
}

function fixture(t, files) {
  const root = mkdtempSync(path.join(tmpdir(), "eatbid-feature-folders-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  write(root, files);
  return root;
}

const inspect = (t, files) => inspectFeatureFolders({ repoRoot: fixture(t, files) });
const broken = (report) => report.findings.map(({ rule, path: file }) => `${rule} ${file.replace(`${MODULE}/`, "")}`);

/** 배선까지 옮긴 기능 하나와 그 기능을 싣는 조립 파일. */
const FINISHED = {
  [`${MODULE}/procurement.module.ts`]: 'import { AlphaModule } from "./alpha/alpha.module";',
  [`${MODULE}/alpha/alpha.module.ts`]: 'import { FindAlpha } from "./application/find-alpha";',
  [`${MODULE}/alpha/application/find-alpha.ts`]: "export class FindAlpha {}",
};

test("기능 폴더 안의 계층, shared 개념 폴더와 모듈 조립 파일은 통과한다", (t) => {
  const report = inspect(t, {
    ...FINISHED,
    [`${MODULE}/alpha/infrastructure/drizzle/drizzle-alpha-reader.ts`]: 'import { rows } from "../../../shared/ledger/application/rows";',
    [`${MODULE}/shared/ledger/application/rows.ts`]: "export const rows = [];",
    [`${MODULE}/shared/ledger/ledger.module.ts`]: "",
    "apps/server/src/modules/reference/application/get-regions.ts": "",
    "apps/server/src/modules/reference/reference.module.ts": 'import { r } from "./application/get-regions";',
  });
  assert.deepEqual(broken(report), []);
});

test("새 운영 파일을 옛 평평한 자리나 계층 없는 자리에 만들면 걸리고 시험은 걸리지 않는다", (t) => {
  const report = inspect(t, {
    ...FINISHED,
    [`${MODULE}/application/find-beta.ts`]: "",
    [`${MODULE}/application/find-beta.test.ts`]: "",
    [`${MODULE}/beta.module.ts`]: "",
    [`${MODULE}/alpha/helper.ts`]: "",
    [`${MODULE}/alpha/testing/alpha-fixture.ts`]: "",
    [`${MODULE}/domain/__fixtures__/rows.ts`]: "",
    [`${MODULE}/shared/rows.ts`]: "",
  });
  assert.deepEqual(broken(report).sort(), [
    "file-outside-feature alpha/helper.ts",
    "file-outside-feature application/find-beta.ts",
    "file-outside-feature beta.module.ts",
    "file-outside-feature shared/rows.ts",
  ]);
});

test("modules·platform 밖의 새 폴더와 modules 바로 아래 파일은 조립 파일이 아니라 자리를 벗어난 파일이다", (t) => {
  const report = inspect(t, {
    ...FINISHED,
    "apps/server/src/main.ts": "",
    "apps/server/src/app.module.ts": `import { ProcurementModule } from "./modules/procurement/procurement.module";`,
    "apps/server/src/bootstrap/create-app.ts": 'import { AppModule } from "../app.module";',
    "apps/server/src/common/relay.ts": 'export { FindAlpha } from "../modules/procurement/alpha/application/find-alpha";',
    "apps/server/src/modules/relay.tsx": "",
  });
  assert.deepEqual(broken(report).sort(), [
    "file-outside-feature apps/server/src/common/relay.ts",
    "file-outside-feature apps/server/src/modules/relay.tsx",
    "outside-imports-finished-feature apps/server/src/common/relay.ts",
  ]);
});

test("기능끼리의 import와 shared에서 기능으로 가는 import를 type import와 재수출까지 막는다", (t) => {
  const report = inspect(t, {
    ...FINISHED,
    [`${MODULE}/beta/application/find-beta.ts`]: 'import type { FindAlpha } from "../../alpha/application/find-alpha";',
    [`${MODULE}/shared/ledger/application/rows.ts`]: 'export { FindAlpha } from "../../../alpha/application/find-alpha";',
  });
  assert.deepEqual(broken(report), [
    "feature-imports-feature beta/application/find-beta.ts",
    "shared-imports-feature shared/ledger/application/rows.ts",
  ]);
});

test("이름 붙인 재수출, import 자료형, src 밖으로 나갔다 들어오는 경로로도 다른 기능에 닿지 못한다", (t) => {
  const target = "alpha/application/find-alpha";
  const report = inspect(t, {
    ...FINISHED,
    [`${MODULE}/beta/application/star.ts`]: `export * as alpha from "../../${target}";`,
    [`${MODULE}/beta/application/type-star.ts`]: `export type * as Alpha from "../../${target}";`,
    [`${MODULE}/beta/application/type-query.ts`]: `export type Alpha = import("../../${target}").FindAlpha;`,
    [`${MODULE}/beta/application/around.ts`]: `import type { FindAlpha } from "../../../../../src/modules/procurement/${target}";`,
  });
  assert.deepEqual(broken(report), ["around", "star", "type-query", "type-star"].map((name) => `feature-imports-feature beta/application/${name}.ts`));
});

test("운영 파일은 testing·표본·시험 파일을 거쳐 돌아가지 못한다", (t) => {
  const report = inspect(t, {
    ...FINISHED,
    [`${MODULE}/testing/relay.ts`]: 'export { FindAlpha } from "../alpha/application/find-alpha";',
    [`${MODULE}/domain/__fixtures__/rows.ts`]: "",
    [`${MODULE}/beta/application/find-beta.ts`]: 'import { FindAlpha } from "../../testing/relay";',
    [`${MODULE}/beta/application/find-beta.test.ts`]: 'import { FindAlpha } from "../../testing/relay";',
    [`${MODULE}/beta/application/rows.ts`]: 'import { rows } from "../../domain/__fixtures__/rows";',
  });
  assert.deepEqual(broken(report), [
    "production-imports-testing beta/application/find-beta.ts",
    "production-imports-testing beta/application/rows.ts",
  ]);
});

test("기능과 shared의 module 파일은 다른 모듈의 provider를 받으려고 그 모듈의 조립 파일을 import할 수 있다", (t) => {
  const report = inspect(t, {
    ...FINISHED,
    "apps/server/src/modules/entitlement/entitlement.module.ts": "",
    [`${MODULE}/beta/beta.module.ts`]: 'import { EntitlementModule } from "../../entitlement/entitlement.module";',
    [`${MODULE}/shared/firm/firm.module.ts`]: 'import { EntitlementModule } from "../../../entitlement/entitlement.module";',
    [`${MODULE}/beta/application/find-beta.ts`]: 'import { EntitlementModule } from "../../../entitlement/entitlement.module";',
  });
  assert.deepEqual(broken(report), ["imports-assembly beta/application/find-beta.ts"]);
});

test("그 밖의 파일은 조립 파일을 import하지 못해 조립 파일이 기능 내부를 건네는 자리가 되지 못한다", (t) => {
  const report = inspect(t, {
    ...FINISHED,
    "apps/server/src/app.module.ts": 'import { P } from "./modules/procurement/procurement.module";',
    "apps/server/src/bootstrap/relay.ts": 'export { FindAlpha } from "../modules/procurement/alpha/application/find-alpha";',
    [`${MODULE}/beta/application/find-beta.ts`]: 'import { FindAlpha } from "../../../../bootstrap/relay";',
    [`${MODULE}/shared/ledger/ledger.module.ts`]: 'import { P } from "../../procurement.module";',
  });
  assert.deepEqual(broken(report), ["imports-assembly beta/application/find-beta.ts", "imports-assembly shared/ledger/ledger.module.ts"]);
});

test("tsconfig의 baseUrl로 적은 src/ 경로도 같은 import로 본다", (t) => {
  const report = inspect(t, {
    ...FINISHED,
    [`${MODULE}/beta/application/find-beta.ts`]: 'import type { FindAlpha } from "src/modules/procurement/alpha/application/find-alpha";',
  });
  assert.deepEqual(broken(report), ["feature-imports-feature beta/application/find-beta.ts"]);
});

test("옛 파일은 배선까지 옮긴 기능을 쓸 수 없고, 옮기는 중이라 module 파일이 없는 기능 폴더는 쓸 수 있다", (t) => {
  const report = inspect(t, {
    ...FINISHED,
    [`${MODULE}/application/old-screen.ts`]: 'import { FindAlpha } from "../alpha/application/find-alpha";',
    [`${MODULE}/application/get-beta.ts`]: 'import { row } from "../beta/application/new-row";',
    [`${MODULE}/beta/application/new-row.ts`]: "export const row = 1;",
  });
  assert.deepEqual(broken(report).filter((item) => !item.startsWith("file-outside-feature")), [
    "outside-imports-finished-feature application/old-screen.ts",
  ]);
});

test("platform은 모듈의 조립 파일도 import할 수 없다", (t) => {
  const report = inspect(t, { ...FINISHED, "apps/server/src/platform/boot.ts": 'import { P } from "../modules/procurement/procurement.module";' });
  assert.deepEqual(broken(report), ["platform-imports-module apps/server/src/platform/boot.ts"]);
});

test("platform이 모듈 파일을 import하면 걸리고, 폴더를 지울 때 고칠 바깥 파일에는 조립 파일과 platform이 함께 잡힌다", (t) => {
  const report = inspect(t, {
    ...FINISHED,
    "apps/server/src/platform/database/database.module.ts":
      'import { DrizzleAlphaReader } from "../../modules/procurement/alpha/infrastructure/drizzle/drizzle-alpha-reader";',
    [`${MODULE}/alpha/infrastructure/drizzle/drizzle-alpha-reader.ts`]: "export class DrizzleAlphaReader {}",
  });
  assert.deepEqual(broken(report), ["platform-imports-module apps/server/src/platform/database/database.module.ts"]);
  assert.deepEqual(report.folders.get("procurement/alpha"), [
    "modules/procurement/procurement.module.ts",
    "platform/database/database.module.ts",
  ]);
});

/** 옛 파일 하나가 목록에 적힌 채 커밋된 저장소. 그 위에 `change`를 얹고 검사를 돌린다. */
function check(t, change, { args = [], baseOf = () => undefined } = {}) {
  const old = `${MODULE}/application/old.ts`;
  const root = fixture(t, { ...FINISHED, [PROBLEM_FILTER_PATH]: PROBLEM_FILTER, [old]: "", [LIST]: JSON.stringify({ "file-outside-feature": [old] }) });
  const git = (...command) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...command], { cwd: root, stdio: "ignore" });
  git("init", "-b", "main");
  git("add", ".");
  git("commit", "-m", "기준");
  git("switch", "-c", "work");
  change({ write: (files) => write(root, files), remove: (file) => rmSync(path.join(root, file)), old });
  git("add", ".");
  git("commit", "--allow-empty", "-m", "변경");
  const env = { ...process.env, SERVER_BOUNDARIES_ROOT: root };
  delete env.EATBID_CHANGED_BASE;
  const base = baseOf(execFileSync("git", ["rev-parse", "--short", "main"], { cwd: root, encoding: "utf8" }).trim());
  if (base) env.EATBID_CHANGED_BASE = base;
  const result = spawnSync(process.execPath, [CHECKER, ...args], { env, encoding: "utf8" });
  return { status: result.status, output: result.stdout + result.stderr };
}

test("목록에 있는 옛 파일은 통과하고, 옛 자리에 새 파일을 만들면 새 자리를 알려 주며 실패한다", (t) => {
  assert.equal(check(t, () => {}).status, 0);

  const added = check(t, ({ write: add }) => add({ [`${MODULE}/application/new.ts`]: "" }));
  assert.equal(added.status, 1);
  assert.match(added.output, /application\/new\.ts:1 \[file-outside-feature\] 새 운영 파일은 `modules\/<모듈>\/<기능>/u);
});

test("새 파일을 목록에 손으로 적어도, 기준을 스스로 찾든 pre-commit 드라이버가 넘기든 목록이 늘었다고 실패한다", (t) => {
  const grow = ({ write: add, old }) => {
    const added = `${MODULE}/application/new.ts`;
    add({ [added]: "", [LIST]: JSON.stringify({ "file-outside-feature": [added, old] }) });
  };
  for (const baseOf of [() => undefined, (commit) => `origin/main@${commit}`]) {
    const grown = check(t, grow, { baseOf });
    assert.equal(grown.status, 1);
    assert.match(grown.output, /application\/new\.ts'가 늘었습니다/u);
  }
});

test("넘겨받은 기준 commit을 찾지 못하면 목록이 늘었는지 모르는 채 통과시키지 않는다", (t) => {
  assert.notEqual(check(t, () => {}, { baseOf: () => "origin/main@0123456789" }).status, 0);
});

test("옛 파일을 옮기고 목록을 그대로 두면 지울 명령을 알려 주고, 그 명령은 사라진 항목만 지운다", (t) => {
  const moved = check(t, ({ remove, old }) => remove(old));
  assert.equal(moved.status, 1);
  assert.match(moved.output, /--prune-baseline/u);

  assert.equal(check(t, ({ remove, old }) => remove(old), { args: ["--prune-baseline"] }).status, 0);
});
