import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { DESIGN_TOKEN_RULES, designTokenFindings } from "./web-boundaries/design-tokens.mjs";
import { inspectWebBoundaries } from "./web-boundaries/inspect.mjs";

const THEME = "apps/web/src/styles/themes/eatbid.css";
const themeFile = ":root { --eb-brand: #3182f6; }\n.dark { --eb-brand: #4c97ff; }\n";

function withTree(files, run) {
  const root = mkdtempSync(path.join(tmpdir(), "eatbid-design-tokens-"));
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

test("초록 계열 클래스는 어느 접두(bg·text·outline·dark:)로 써도 잡는다", () => {
  withTree(
    {
      [THEME]: themeFile,
      "apps/web/src/app/a.tsx": "export const A = () => <span className='dark:bg-emerald-400/20 text-teal-700'>x</span>;\n",
      "apps/web/src/app/b.tsx": "export const B = `outline-lime-500 ${'x'}`;\n",
      "apps/web/src/app/c.tsx": "export const C = 'bg-primary text-green';\n",
    },
    (root, sourceRoot) => {
      const findings = designTokenFindings(root, sourceRoot);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/a.tsx"), [DESIGN_TOKEN_RULES.GREEN_CLASS]);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/b.tsx"), [DESIGN_TOKEN_RULES.GREEN_CLASS]);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/c.tsx"), []);
    },
  );
});

test("색 글자값은 테마 파일과 meta 거울 밖에서 잡고, 주석의 이슈 번호와 이름 조각은 색으로 읽지 않는다", () => {
  withTree(
    {
      [THEME]: themeFile,
      "apps/web/src/shell/theme/meta-theme-color.ts": "export const C = { light: '#f9fafb' };\n",
      "apps/web/src/app/hex.tsx": "export const X = <p style={{ color: '#6b7280' }}>x</p>;\n",
      "apps/web/src/app/fn.ts": "export const X = 'oklch(0.43 0.085 158)';\n",
      "apps/web/src/app/comment.ts": "// 이슈 #228에서 정했다 /* #abc */\nexport const X = '/setup#region-preference';\nexport const Y = '#add-button';\n",
      "apps/web/src/styles/globals.css": "/* #000 */ .a { mask: linear-gradient(black, transparent); }\n",
      "apps/web/src/styles/bad.css": ".a { color: rgb(0 0 0 / 0.5); }\n",
    },
    (root, sourceRoot) => {
      const findings = designTokenFindings(root, sourceRoot);
      const literal = findings.filter((item) => item.rule === DESIGN_TOKEN_RULES.COLOR_LITERAL).map((item) => item.path).sort();
      assert.deepEqual(literal, ["apps/web/src/app/fn.ts", "apps/web/src/app/hex.tsx", "apps/web/src/styles/bad.css"]);
    },
  );
});

test("테마 파일이 둘이면 실패하고 하나면 통과한다", () => {
  withTree({ [THEME]: themeFile, "apps/web/src/styles/themes/light-green.css": themeFile }, (root, sourceRoot) => {
    const findings = designTokenFindings(root, sourceRoot);
    assert.equal(findings.filter((item) => item.rule === DESIGN_TOKEN_RULES.THEME_FILE_COUNT).length, 1);
  });
  withTree({ [THEME]: themeFile }, (root, sourceRoot) => {
    assert.deepEqual(designTokenFindings(root, sourceRoot), []);
  });
});

test("임의 글자 크기·임의 폭·손으로 지은 화면 틀을 잡고 이름 붙은 값은 통과시킨다", () => {
  withTree(
    {
      [THEME]: themeFile,
      "apps/web/src/app/size.tsx": "export const A = <p className='text-[15px] font-bold'>x</p>;\n",
      "apps/web/src/app/width.tsx": "export const A = <col className='w-[250px]' />;\n",
      "apps/web/src/app/frame.tsx": "export const A = <section className='mx-auto w-full max-w-[1180px] px-4'>x</section>;\n",
      "apps/web/src/app/ok.tsx": "export const A = <section className='max-w-page text-body w-62'>x</section>;\n",
    },
    (root, sourceRoot) => {
      const findings = designTokenFindings(root, sourceRoot);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/size.tsx"), [DESIGN_TOKEN_RULES.TEXT_ARBITRARY_SIZE]);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/width.tsx"), [DESIGN_TOKEN_RULES.ARBITRARY_WIDTH]);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/frame.tsx"), [DESIGN_TOKEN_RULES.ARBITRARY_WIDTH, DESIGN_TOKEN_RULES.FRAME_BYPASS]);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/ok.tsx"), []);
    },
  );
});

test("날 form 요소와 TanStack Form 원본 import는 폼 틀 밖에서 쓰면 잡는다", () => {
  withTree(
    {
      [THEME]: themeFile,
      "apps/web/src/shared/ui/form.tsx":
        "import { createFormHook } from '@tanstack/react-form';\nvoid createFormHook;\nexport const F = () => <form />;\n",
      "apps/web/src/app/(admin)/admin/x/components/hand-form.tsx":
        "export const H = () => <form onSubmit={(e) => e.preventDefault()}><input /></form>;\n",
      "apps/web/src/app/(admin)/admin/x/components/direct.tsx":
        "import { useForm } from '@tanstack/react-form';\nvoid useForm;\n",
      "apps/web/src/app/(admin)/admin/x/components/app-form.tsx":
        "import { useAppForm } from '@/shared/ui/form';\nvoid useAppForm;\nexport const A = () => <section aria-label='form' />;\n",
      "apps/web/src/app/(admin)/admin/x/components/word.tsx": "export const W = () => <p>form</p>;\n",
    },
    (root, sourceRoot) => {
      const findings = designTokenFindings(root, sourceRoot);
      assert.deepEqual(findings.map((item) => `${item.rule} ${item.path}`).sort(), [
        `${DESIGN_TOKEN_RULES.FORM_OWNER} apps/web/src/app/(admin)/admin/x/components/direct.tsx`,
        `${DESIGN_TOKEN_RULES.FORM_OWNER} apps/web/src/app/(admin)/admin/x/components/hand-form.tsx`,
        `${DESIGN_TOKEN_RULES.FORM_OWNER} apps/web/src/app/(admin)/admin/x/components/hand-form.tsx`,
      ]);
    },
  );
});

test("form 없이 짓는 손 입력 칸과 form-core·Base UI Form 우회는 잡고 검색 칸과 입력 primitive는 둔다", () => {
  withTree(
    {
      [THEME]: themeFile,
      "apps/web/src/app/(admin)/admin/x/components/click-form.tsx":
        "import { Input } from '@/shared/ui/input';\nexport const C = () => <div><Input value='' /><button onClick={() => {}}>저장</button></div>;\n",
      "apps/web/src/app/(admin)/admin/x/components/alias.tsx":
        "import { Textarea as Box } from '@/shared/ui/textarea';\nexport const B = () => <Box value='' />;\n",
      "apps/web/src/app/(admin)/admin/x/components/core.tsx": "import { FormApi } from '@tanstack/form-core';\nvoid FormApi;\n",
      "apps/web/src/app/(admin)/admin/x/components/base-form.tsx": "import { Form } from '@base-ui/react/form';\nvoid Form;\n",
      "apps/web/src/app/(admin)/admin/x/components/created.tsx": "import { createElement } from 'react';\nexport const E = () => createElement('form');\n",
      "apps/web/src/app/(admin)/admin/x/components/search.tsx":
        "import { Input } from '@/shared/ui/input';\nexport const S = () => <Input type='search' aria-label='찾기' />;\n",
      "apps/web/src/shared/ui/input-group.tsx": "export const G = () => <input data-slot='input-group-control' />;\n",
    },
    (root, sourceRoot) => {
      const findings = designTokenFindings(root, sourceRoot);
      assert.deepEqual(findings.map((item) => `${item.rule} ${item.path}`).sort(), [
        `${DESIGN_TOKEN_RULES.FORM_OWNER} apps/web/src/app/(admin)/admin/x/components/alias.tsx`,
        `${DESIGN_TOKEN_RULES.FORM_OWNER} apps/web/src/app/(admin)/admin/x/components/base-form.tsx`,
        `${DESIGN_TOKEN_RULES.FORM_OWNER} apps/web/src/app/(admin)/admin/x/components/click-form.tsx`,
        `${DESIGN_TOKEN_RULES.FORM_OWNER} apps/web/src/app/(admin)/admin/x/components/core.tsx`,
        `${DESIGN_TOKEN_RULES.FORM_OWNER} apps/web/src/app/(admin)/admin/x/components/created.tsx`,
      ]);
    },
  );
});

test("토스트와 숫자 표기는 주인 파일 밖에서 쓰면 잡는다", () => {
  withTree(
    {
      [THEME]: themeFile,
      "apps/web/src/shared/ui/notify.ts": "import { toast } from '@/shared/ui/toast';\nvoid toast;\n",
      "apps/web/src/shared/lib/number-format.ts": "export const f = (n: number) => n.toLocaleString('ko-KR');\n",
      "apps/web/src/capabilities/x/components/hub.tsx": "import { toast } from 'sonner';\nvoid toast;\n",
      "apps/web/src/shared/ui/toast.tsx": "import { Toast } from '@base-ui/react/toast';\nvoid Toast;\n",
      "apps/web/src/shared/ui/sonner.tsx": "import { Toaster } from 'sonner';\nvoid Toaster;\n",
      "apps/web/src/capabilities/x/components/official.tsx": "import { Toaster } from '@/shared/ui/toast';\nvoid Toaster;\n",
      "apps/web/src/capabilities/x/components/manager.tsx": "import { toastManager } from '@/shared/ui/toast-manager';\nvoid toastManager;\n",
      "apps/web/src/capabilities/x/components/primitive.tsx": "import { Toast } from '@base-ui/react/toast';\nvoid Toast;\n",
      "apps/web/src/capabilities/x/components/root.tsx": "import { Toast } from '@base-ui/react';\nvoid Toast;\n",
      "apps/web/src/capabilities/x/components/dialog.tsx": "import { Dialog } from '@base-ui/react/dialog';\nvoid Dialog;\n",
      "apps/web/src/entities/y/utils/count.ts": "export const c = (n: number) => new Intl.NumberFormat('ko-KR').format(n);\n",
      "apps/web/src/entities/y/utils/count.test.ts": "export const c = (n: number) => n.toLocaleString();\n",
    },
    (root, sourceRoot) => {
      const findings = designTokenFindings(root, sourceRoot);
      assert.deepEqual(findings.map((item) => `${item.rule} ${item.path}`).sort(), [
        `${DESIGN_TOKEN_RULES.NUMBER_FORMAT_OWNER} apps/web/src/entities/y/utils/count.ts`,
        `${DESIGN_TOKEN_RULES.TOAST_OWNER} apps/web/src/capabilities/x/components/hub.tsx`,
        `${DESIGN_TOKEN_RULES.TOAST_OWNER} apps/web/src/capabilities/x/components/manager.tsx`,
        `${DESIGN_TOKEN_RULES.TOAST_OWNER} apps/web/src/capabilities/x/components/official.tsx`,
        `${DESIGN_TOKEN_RULES.TOAST_OWNER} apps/web/src/capabilities/x/components/primitive.tsx`,
        `${DESIGN_TOKEN_RULES.TOAST_OWNER} apps/web/src/capabilities/x/components/root.tsx`,
        `${DESIGN_TOKEN_RULES.TOAST_OWNER} apps/web/src/shared/ui/sonner.tsx`,
      ]);
    },
  );
});

test("aria-current 단축 변형은 group·peer 접두까지 잡고, 값을 적은 변형과 주석은 통과시킨다", () => {
  withTree(
    {
      [THEME]: themeFile,
      "apps/web/src/shell/a.tsx": "export const A = () => <a aria-current='page' className='aria-current:text-ink'>x</a>;\n",
      "apps/web/src/shell/b.tsx": "export const B = `group-aria-current:border-primary ${'x'}`;\n",
      "apps/web/src/shell/c.tsx": "// `aria-current:` 단축은 쓰지 않는다\nexport const C = 'aria-[current=page]:text-ink aria-[current=date]:bg-primary';\n",
    },
    (root, sourceRoot) => {
      const findings = designTokenFindings(root, sourceRoot).filter((item) => item.rule === DESIGN_TOKEN_RULES.ARIA_CURRENT_SHORTHAND);
      assert.deepEqual(findings.map((item) => item.path).sort(), ["apps/web/src/shell/a.tsx", "apps/web/src/shell/b.tsx"]);
    },
  );
});

test("움직임 줄이기 분기(미디어 질의·motion-safe:·motion-reduce:·matchMedia)는 CSS와 TS 모두 잡고, 주석과 다른 motion 이름은 통과시킨다", () => {
  withTree(
    {
      [THEME]: themeFile,
      "apps/web/src/styles/a.css": "@media (prefers-reduced-motion: reduce) { :root { --x: 0ms; } }\n",
      "apps/web/src/styles/b.css": "/* prefers-reduced-motion은 따르지 않는다 */ .a { transition-duration: var(--motion-duration-state); }\n",
      "apps/web/src/shared/ui/c.tsx": "export const C = () => <i className='animate-spin motion-reduce:animate-none'>x</i>;\n",
      "apps/web/src/shared/ui/d.tsx": "export const D = `group-open:rotate-180 motion-safe:transition-transform ${'x'}`;\n",
      "apps/web/src/shared/ui/e.ts": "export const E = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;\n",
      "apps/web/src/shared/ui/f.tsx": "// motion-reduce: 쓰지 않는다\nexport const F = 'motion-duration-press data-[motion=on]:opacity-100';\n",
      "apps/web/src/styles/g.css": "@variant motion-safe { .a { transition: opacity 1s; } }\n",
      "apps/web/src/shared/ui/h.tsx": "import { MotionConfig, useReducedMotion } from 'motion/react';\nexport const H = () => <MotionConfig reducedMotion='user'>{String(useReducedMotion())}</MotionConfig>;\n",
    },
    (root, sourceRoot) => {
      const findings = designTokenFindings(root, sourceRoot).filter((item) => item.rule === DESIGN_TOKEN_RULES.REDUCED_MOTION);
      assert.deepEqual(findings.map((item) => item.path).sort(), [
        "apps/web/src/shared/ui/c.tsx",
        "apps/web/src/shared/ui/d.tsx",
        "apps/web/src/shared/ui/e.ts",
        "apps/web/src/shared/ui/h.tsx",
        "apps/web/src/styles/a.css",
        "apps/web/src/styles/g.css",
      ]);
    },
  );
});

test("옛 위반은 기준 목록으로 넘어가고, 목록에 없는 새 위반과 주인 규칙 위반은 보고한다", async () => {
  await withTree(
    {
      [THEME]: themeFile,
      "apps/web/src/app/(workspace)/review/old.tsx": "export const A = <i className='bg-emerald-600'>x</i>;\n",
      "apps/web/src/app/(workspace)/work/new.tsx": "export const A = <i className='bg-teal-600'>x</i>;\n",
      "apps/web/src/app/(workspace)/work/toast.tsx": "import { toast } from 'sonner';\nvoid toast;\n",
    },
    async (root, sourceRoot) => {
      const baseline = new Map([[DESIGN_TOKEN_RULES.GREEN_CLASS, new Set(["apps/web/src/app/(workspace)/review/old.tsx"])]]);
      const report = await inspectWebBoundaries({ repoRoot: root, sourceRoot, baseline });
      const reported = report.findings.filter((item) => Object.values(DESIGN_TOKEN_RULES).includes(item.rule)).map((item) => `${item.rule} ${item.path}`).sort();
      assert.deepEqual(reported, [
        `${DESIGN_TOKEN_RULES.GREEN_CLASS} apps/web/src/app/(workspace)/work/new.tsx`,
        `${DESIGN_TOKEN_RULES.TOAST_OWNER} apps/web/src/app/(workspace)/work/toast.tsx`,
      ]);
      assert.deepEqual(report.baselined.map((item) => item.path), ["apps/web/src/app/(workspace)/review/old.tsx"]);
    },
  );
});
