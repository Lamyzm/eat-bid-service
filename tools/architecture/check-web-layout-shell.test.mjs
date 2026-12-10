import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { LAYOUT_SHELL_RULES, layoutShellFindings } from "./web-boundaries/layout-shell.mjs";

function withTree(files, run) {
  const root = mkdtempSync(path.join(tmpdir(), "eatbid-layout-shell-"));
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

test("화면 높이 단위는 100vh·h-screen·--vh·머리 높이를 숫자로 뺀 calc를 잡고 dvh와 변수 빼기는 허용한다", () => {
  withTree(
    {
      "apps/web/src/app/a.tsx": "export const A = () => <div className='min-h-screen'>x</div>;\n",
      "apps/web/src/app/b.tsx": "export const B = { minHeight: '100vh' };\n",
      "apps/web/src/styles/c.css": ".c { height: calc(100dvh - 69px); }\n",
      "apps/web/src/styles/d.css": ":root { --vh: 1px; }\n",
      "apps/web/src/app/ok.tsx": "export const O = () => <div className='min-h-dvh h-dvh min-h-svh'>x</div>;\n",
      "apps/web/src/styles/ok.css": "/* 100vh 금지 */ .o { height: calc(100dvh - var(--workspace-header-height)); }\n",
    },
    (root, sourceRoot) => {
      const findings = layoutShellFindings(root, sourceRoot);
      for (const file of ["apps/web/src/app/a.tsx", "apps/web/src/app/b.tsx", "apps/web/src/styles/c.css", "apps/web/src/styles/d.css"]) {
        assert.deepEqual(rulesOf(findings, file), [LAYOUT_SHELL_RULES.VIEWPORT_HEIGHT_UNIT], file);
      }
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/ok.tsx"), []);
      assert.deepEqual(rulesOf(findings, "apps/web/src/styles/ok.css"), []);
    },
  );
});

test("JS로 화면·요소 크기를 재는 속성 접근을 잡고 같은 낱말의 글자값은 잡지 않는다", () => {
  withTree(
    {
      "apps/web/src/app/a.tsx": "export const useA = () => window.innerWidth > 1024;\n",
      "apps/web/src/app/b.tsx": "export const b = (el: HTMLElement) => el.offsetHeight;\n",
      "apps/web/src/app/ok.ts": "export const label = 'innerWidth';\n",
    },
    (root, sourceRoot) => {
      const findings = layoutShellFindings(root, sourceRoot);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/a.tsx"), [LAYOUT_SHELL_RULES.JS_VIEWPORT_MEASURE]);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/b.tsx"), [LAYOUT_SHELL_RULES.JS_VIEWPORT_MEASURE]);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/ok.ts"), []);
    },
  );
});

test("확대를 막는 viewport 값은 객체 속성으로 써도 meta 글로 써도 잡는다", () => {
  withTree(
    {
      "apps/web/src/app/layout.tsx": "export const viewport = { maximumScale: 1 };\n",
      "apps/web/src/app/meta.tsx": "export const M = () => <meta name='viewport' content='width=device-width, user-scalable=no' />;\n",
    },
    (root, sourceRoot) => {
      const findings = layoutShellFindings(root, sourceRoot);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/layout.tsx"), [LAYOUT_SHELL_RULES.ZOOM_LOCK]);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/meta.tsx"), [LAYOUT_SHELL_RULES.ZOOM_LOCK]);
    },
  );
});

test("overflow-x-hidden은 셸·화면에서 잡고 스스로 스크롤하는 shared/ui 팝업 목록은 허용한다", () => {
  withTree(
    {
      "apps/web/src/app/layout.tsx": "export const L = () => <body className='overflow-x-hidden'>x</body>;\n",
      "apps/web/src/styles/s.css": "body { overflow-x: hidden; }\n",
      "apps/web/src/shared/ui/select.tsx": "export const S = () => <div className='overflow-x-hidden overflow-y-auto'>x</div>;\n",
      "apps/web/src/app/ok.tsx": "export const O = () => <body className='overflow-x-clip'>x</body>;\n",
    },
    (root, sourceRoot) => {
      const findings = layoutShellFindings(root, sourceRoot);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/layout.tsx"), [LAYOUT_SHELL_RULES.OVERFLOW_X_HIDDEN]);
      assert.deepEqual(rulesOf(findings, "apps/web/src/styles/s.css"), [LAYOUT_SHELL_RULES.OVERFLOW_X_HIDDEN]);
      assert.deepEqual(rulesOf(findings, "apps/web/src/shared/ui/select.tsx"), []);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/ok.tsx"), []);
    },
  );
});

test("overscroll-none은 클래스든 CSS든 잡고 안쪽 패널의 overscroll-contain은 허용한다", () => {
  withTree(
    {
      "apps/web/src/styles/theme.css": "body { @apply overscroll-none; }\n",
      "apps/web/src/styles/raw.css": "body { overscroll-behavior-y: none; }\n",
      "apps/web/src/app/ok.tsx": "export const O = () => <div className='overscroll-contain'>x</div>;\n",
    },
    (root, sourceRoot) => {
      const findings = layoutShellFindings(root, sourceRoot);
      assert.deepEqual(rulesOf(findings, "apps/web/src/styles/theme.css"), [LAYOUT_SHELL_RULES.OVERSCROLL_NONE]);
      assert.deepEqual(rulesOf(findings, "apps/web/src/styles/raw.css"), [LAYOUT_SHELL_RULES.OVERSCROLL_NONE]);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/ok.tsx"), []);
    },
  );
});

test("JSX <br>과 루트 layout 밖의 HTML 문자열 주입을 잡는다", () => {
  withTree(
    {
      "apps/web/src/app/a.tsx": "export const A = () => <p>첫 줄<br />둘째 줄</p>;\n",
      "apps/web/src/app/b.tsx": "export const B = () => <div dangerouslySetInnerHTML={{ __html: 'x' }} />;\n",
      "apps/web/src/app/layout.tsx": "export const L = () => <script dangerouslySetInnerHTML={{ __html: 'x' }} />;\n",
    },
    (root, sourceRoot) => {
      const findings = layoutShellFindings(root, sourceRoot);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/a.tsx"), [LAYOUT_SHELL_RULES.MANUAL_LINE_BREAK]);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/b.tsx"), [LAYOUT_SHELL_RULES.INLINE_HTML]);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/layout.tsx"), []);
    },
  );
});

test("랜딩 경로의 표제 안 <br>만 허용하고 랜딩 본문과 업무 화면 표제의 <br>은 잡는다", () => {
  withTree(
    {
      "apps/web/src/app/(landing)/hero.tsx": "export const H = () => <h1>첫 줄<br />둘째 줄</h1>;\n",
      "apps/web/src/app/(landing)/how.tsx": "export const T = () => <LandingTitle id='t'>첫 줄<br />둘째 줄</LandingTitle>;\n",
      "apps/web/src/app/(landing)/body.tsx": "export const B = () => <p>첫 줄<br />둘째 줄</p>;\n",
      "apps/web/src/app/(workspace)/work/page.tsx": "export const W = () => <h1>첫 줄<br />둘째 줄</h1>;\n",
    },
    (root, sourceRoot) => {
      const findings = layoutShellFindings(root, sourceRoot);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/(landing)/hero.tsx"), []);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/(landing)/how.tsx"), []);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/(landing)/body.tsx"), [LAYOUT_SHELL_RULES.MANUAL_LINE_BREAK]);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/(workspace)/work/page.tsx"), [LAYOUT_SHELL_RULES.MANUAL_LINE_BREAK]);
    },
  );
});

test("시험 파일과 fixture는 보지 않는다", () => {
  withTree(
    {
      "apps/web/src/app/a.test.tsx": "export const A = () => <div className='h-screen'>x</div>;\n",
      "apps/web/src/app/__fixtures__/b.tsx": "export const B = () => <br />;\n",
    },
    (root, sourceRoot) => assert.deepEqual(layoutShellFindings(root, sourceRoot), []),
  );
});

test("화면 틀 파일의 손 폭(max-w·mx-auto·w-[Npx])을 잡고 긴 글의 max-w-prose와 틀 밖 부품은 허용한다", () => {
  withTree(
    {
      "apps/web/src/app/(workspace)/a/page.tsx": "export const A = () => <div className='mx-auto max-w-5xl'>x</div>;\n",
      "apps/web/src/app/(workspace)/b/_components/b-frame.tsx": "export const B = () => <div className='sm:max-w-[960px]'>x</div>;\n",
      "apps/web/src/app/(workspace)/layout.tsx": "export const L = () => <div className='w-[1280px]'>x</div>;\n",
      "apps/web/src/app/(public)/ok/page.tsx": "export const O = () => <p className='max-w-prose min-w-0 min-w-[2px]'>x</p>;\n",
      "apps/web/src/app/(workspace)/b/_b/components/row.tsx": "export const R = () => <div className='mx-auto max-w-read'>x</div>;\n",
    },
    (root, sourceRoot) => {
      const findings = layoutShellFindings(root, sourceRoot);
      for (const file of ["apps/web/src/app/(workspace)/a/page.tsx", "apps/web/src/app/(workspace)/b/_components/b-frame.tsx", "apps/web/src/app/(workspace)/layout.tsx"]) {
        assert.deepEqual(rulesOf(findings, file), [LAYOUT_SHELL_RULES.FRAME_HAND_WIDTH], file);
      }
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/(public)/ok/page.tsx"), []);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/(workspace)/b/_b/components/row.tsx"), []);
    },
  );
});

test("overscroll-y-none과 React style 객체의 overflowX hidden·overscrollBehavior none도 잡는다", () => {
  withTree(
    {
      "apps/web/src/app/a.tsx": "export const A = () => <main className='overscroll-y-none'>x</main>;\n",
      "apps/web/src/app/b.tsx": "export const B = () => <div style={{ overscrollBehavior: 'none' }}>x</div>;\n",
      "apps/web/src/app/c.tsx": "export const C = () => <div style={{ overflowX: 'hidden' }}>x</div>;\n",
      "apps/web/src/app/ok.tsx": "export const O = () => <div style={{ overflowX: 'auto', overscrollBehavior: 'contain' }}>x</div>;\n",
    },
    (root, sourceRoot) => {
      const findings = layoutShellFindings(root, sourceRoot);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/a.tsx"), [LAYOUT_SHELL_RULES.OVERSCROLL_NONE]);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/b.tsx"), [LAYOUT_SHELL_RULES.OVERSCROLL_NONE]);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/c.tsx"), [LAYOUT_SHELL_RULES.OVERFLOW_X_HIDDEN]);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/ok.tsx"), []);
    },
  );
});
