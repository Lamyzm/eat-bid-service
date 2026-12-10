import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { METADATA_OWNER, METADATA_OWNER_RULES, metadataOwnerFindings } from "./web-boundaries/metadata-owner.mjs";

function withTree(files, run) {
  const root = mkdtempSync(path.join(tmpdir(), "eatbid-metadata-owner-"));
  try {
    for (const [relativePath, contents] of Object.entries(files)) {
      const target = path.join(root, relativePath);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, contents, "utf8");
    }
    return run(root, path.join(root, "apps", "web", "src"));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const rulesOf = (findings, filePath) => findings.filter((item) => item.path === filePath).map((item) => item.rule).sort();
const PAGE = "export default function Page() { return null; }\n";

test("화면 page는 metadata나 generateMetadata 중 하나를 내야 한다", () => {
  withTree(
    {
      "apps/web/src/app/(workspace)/a/page.tsx": PAGE,
      "apps/web/src/app/(workspace)/b/page.tsx": `export const metadata = constructMetadata({ title: 'b' });\n${PAGE}`,
      "apps/web/src/app/(workspace)/c/page.tsx": `export async function generateMetadata() { return {}; }\n${PAGE}`,
      "apps/web/src/app/(workspace)/d/page.tsx": `const metadata = {};\nexport { metadata };\n${PAGE}`,
      "apps/web/src/shared/ui/page.tsx": PAGE,
    },
    (root, sourceRoot) => {
      const findings = metadataOwnerFindings(root, sourceRoot);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/(workspace)/a/page.tsx"), [METADATA_OWNER_RULES.PAGE_METADATA_MISSING]);
      for (const name of ["b", "c", "d"]) assert.deepEqual(rulesOf(findings, `apps/web/src/app/(workspace)/${name}/page.tsx`), [], name);
      assert.deepEqual(rulesOf(findings, "apps/web/src/shared/ui/page.tsx"), []);
    },
  );
});

test("공유 카드 리터럴은 메타데이터 함수 밖에서 잡는다", () => {
  withTree(
    {
      [METADATA_OWNER]: "export const m = { openGraph: { title: 'x' }, twitter: { card: 'summary' } };\n",
      "apps/web/src/app/layout.tsx": "export const metadata = { openGraph: { title: 'x' } };\n",
      "apps/web/src/app/ok.tsx": "export const share = (openGraph: string) => openGraph;\n",
    },
    (root, sourceRoot) => {
      const findings = metadataOwnerFindings(root, sourceRoot);
      assert.deepEqual(rulesOf(findings, METADATA_OWNER), []);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/layout.tsx"), [METADATA_OWNER_RULES.METADATA_LITERAL]);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/ok.tsx"), []);
      assert.deepEqual(rulesOf(findings, "apps/web/src/shared/ui/icons.tsx"), []);
    },
  );
});

test("document.title 대입을 잡고 읽기는 허용한다", () => {
  withTree(
    {
      "apps/web/src/app/a.tsx": "export const set = () => { document.title = 'x'; };\n",
      "apps/web/src/app/b.tsx": "export const set = () => { window.document.title = 'x'; };\n",
      "apps/web/src/app/ok.tsx": "export const read = () => document.title;\n",
    },
    (root, sourceRoot) => {
      const findings = metadataOwnerFindings(root, sourceRoot);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/a.tsx"), [METADATA_OWNER_RULES.DOCUMENT_TITLE_WRITE]);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/b.tsx"), [METADATA_OWNER_RULES.DOCUMENT_TITLE_WRITE]);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/ok.tsx"), []);
    },
  );
});

test("JSX <title>은 잡고 SVG 조각 안의 title과 전역 오류 경계는 허용한다", () => {
  withTree(
    {
      "apps/web/src/app/a.tsx": "export const A = () => <><title>화면</title><p>x</p></>;\n",
      "apps/web/src/app/svg.tsx": "export const S = () => <svg><title>그림</title></svg>;\n",
      "apps/web/src/app/g.tsx": "export const G = () => <g><title>점</title><circle r={1} /></g>;\n",
      "apps/web/src/app/global-error.tsx": "export default function E() { return <html><head><title>오류</title></head><body /></html>; }\n",
    },
    (root, sourceRoot) => {
      const findings = metadataOwnerFindings(root, sourceRoot);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/a.tsx"), [METADATA_OWNER_RULES.JSX_TITLE]);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/svg.tsx"), []);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/g.tsx"), []);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/global-error.tsx"), []);
    },
  );
});

test("화면 metadata는 constructMetadata 호출이어야 하고 리터럴·단축 openGraph는 잡는다", () => {
  withTree(
    {
      "apps/web/src/app/(workspace)/a/page.tsx": `export const metadata = { title: 'a' };\n${PAGE}`,
      "apps/web/src/app/(workspace)/b/page.tsx": `import { constructMetadata } from '@/shell/site/metadata';\nexport const metadata = constructMetadata({ title: 'b' });\n${PAGE}`,
      "apps/web/src/app/(workspace)/c/page.tsx": `const openGraph = { title: 'c' };\nexport async function generateMetadata() { return { openGraph }; }\n${PAGE}`,
    },
    (root, sourceRoot) => {
      const findings = metadataOwnerFindings(root, sourceRoot);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/(workspace)/a/page.tsx"), [METADATA_OWNER_RULES.PAGE_METADATA_BYPASS]);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/(workspace)/b/page.tsx"), []);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/(workspace)/c/page.tsx"), [METADATA_OWNER_RULES.METADATA_LITERAL]);
    },
  );
});
