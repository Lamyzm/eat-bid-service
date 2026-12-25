import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { inspectExtensionBoundaries } from "./check-extension-boundaries.mjs";

function withExtension(files, inspect) {
  const root = mkdtempSync(path.join(tmpdir(), "eatbid-extension-boundaries-"));
  try {
    for (const [file, source] of Object.entries(files)) {
      const target = path.join(root, "apps/extension/src", file);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, source);
    }
    return inspect(inspectExtensionBoundaries({ repoRoot: root }));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const rules = (report) => report.findings.map((item) => `${item.path.replace("apps/extension/src/", "")} ${item.rule}`);

test("화면과 어댑터와 백그라운드가 판단을 부르고 진입점이 자기 칸만 부르면 통과한다", () => {
  withExtension(
    {
      "judge/match.ts": "export const same = (a: string, b: string) => a === b;",
      "panel/render.ts": "import { same } from '../judge/match';\nexport const render = same;",
      "eat-adapter/read.ts": "export { same } from '../judge/match';",
      "background/side-panel.ts": "import type { X } from '@eatbid/contracts';\nimport { same } from '../judge/match';\nexport const on = same;",
      "entrypoints/background.ts": "import { on } from '../background/side-panel';",
      "entrypoints/sidepanel/main.ts": "import { render } from '../../panel/render';",
      "entrypoints/eat.content.ts": "import { same } from '../eat-adapter/read';",
    },
    (report) => {
      assert.equal(report.inspectedCount, 7);
      assert.deepEqual(report.findings, []);
    },
  );
});

test("판단이 화면을, 화면이 어댑터를, 백그라운드가 어댑터를 부르면 방향 위반이다", () => {
  withExtension(
    {
      "judge/match.ts": "import { render } from '../panel/render';",
      "panel/render.ts": "const adapter = await import('../eat-adapter/read');",
      "eat-adapter/read.ts": "export * from '../panel/render';",
      "background/side-panel.ts": "import { read } from '../eat-adapter/read';",
    },
    (report) =>
      assert.deepEqual(rules(report), [
        "background/side-panel.ts cell-direction",
        "eat-adapter/read.ts cell-direction",
        "judge/match.ts cell-direction",
        "panel/render.ts cell-direction",
      ]),
  );
});

test("진입점이 남의 칸을 부르거나 소속 없는 진입점·칸이 생기면 실패한다", () => {
  withExtension(
    {
      "entrypoints/sidepanel/main.ts": "import { read } from '../../eat-adapter/read';",
      "entrypoints/popup/main.ts": "export {};",
      "entrypoints/practice/main.ts": "import { same } from '../../judge/match';",
      "shared/util.ts": "export {};",
      "panel/render.ts": "import x from '../entrypoints/background';\nimport y from '../../../web/src/x';",
    },
    (report) =>
      assert.deepEqual(rules(report), [
        "entrypoints/popup/main.ts unknown-entrypoint",
        "entrypoints/practice/main.ts entrypoint-crosses-cell",
        "entrypoints/sidepanel/main.ts entrypoint-crosses-cell",
        "panel/render.ts imports-entrypoint",
        "panel/render.ts outside-source",
        "shared/util.ts unknown-cell",
      ]),
  );
});

test("판단 칸이 WXT·크롬 런타임 패키지를 부르면 실패한다", () => {
  withExtension({ "judge/match.ts": "import { browser } from 'wxt/browser';\nimport { storage } from '#imports';" }, (report) =>
    assert.deepEqual(rules(report), ["judge/match.ts judge-imports-runtime", "judge/match.ts judge-imports-runtime"]),
  );
});

test("저장소의 실제 확장 소스는 칸 경계를 지킨다", () => {
  const report = inspectExtensionBoundaries({ repoRoot: path.resolve(import.meta.dirname, "../..") });
  assert.ok(report.inspectedCount > 0);
  assert.deepEqual(report.findings, []);
});
