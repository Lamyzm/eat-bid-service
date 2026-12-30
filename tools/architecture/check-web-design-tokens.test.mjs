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

const formFindings = (root, sourceRoot) =>
  designTokenFindings(root, sourceRoot)
    .filter((item) => item.rule === DESIGN_TOKEN_RULES.FORM_OWNER)
    // 안내 글 전체가 아니라 갈래(손 폼·글 칸·고름 재료)와 짚은 부품 이름만 맞춘다.
    .map((item) => {
      const kind = item.reason.startsWith("고름 칸") ? "손 폼" : item.reason.startsWith("입력 칸") ? "글 칸" : item.reason.startsWith("체크박스") ? "고름 재료" : "기타";
      const named = /\(([^)]*)\)/.exec(item.reason)?.[1] ?? "";
      return `${item.path.replace("apps/web/src/app/(admin)/admin/x/components/", "")} ${kind}${kind === "고름 재료" ? "" : ` ${named}`}`;
    })
    .sort();

test("고름 칸을 화면 상태로 쥐고 따로 보내는 손 폼은 잡고, 누르면 곧 저장하는 칸·거르기·폼 틀을 쓰는 폼은 둔다", () => {
  withTree(
    {
      [THEME]: themeFile,
      "apps/web/src/app/(admin)/admin/x/components/hand.tsx":
        "import { useState } from 'react';\nimport { Checkbox } from '@/shared/ui/checkbox';\nexport const H = ({ save }) => { const [on, setOn] = useState(false); return <div><Checkbox checked={on} onCheckedChange={setOn} /><button onClick={() => save.mutate(on)}>저장</button></div>; };\n",
      "apps/web/src/app/(admin)/admin/x/components/instant.tsx":
        "import { useState } from 'react';\nimport { Switch } from '@/shared/ui/switch';\nexport const I = ({ save }) => { const [open] = useState(false); return <Switch checked={open} onCheckedChange={(next) => save.mutate(next)} />; };\n",
      "apps/web/src/app/(admin)/admin/x/components/filter.tsx":
        "import { useState } from 'react';\nimport * as S from '@/shared/ui/select';\nexport const F = () => { const [sort, setSort] = useState('a'); return <S.Select value={sort} onValueChange={setSort} />; };\n",
      "apps/web/src/app/(admin)/admin/x/components/framed.tsx":
        "import { useState } from 'react';\nimport { ChoiceChips } from '@/shared/ui/choice-chips';\nexport const G = ({ form, save }) => { const [open] = useState(false); return <form.FormFrame><ChoiceChips value={null} onValueChange={() => save.mutate(open)} /><form.SubmitButton>저장</form.SubmitButton></form.FormFrame>; };\n",
    },
    (root, sourceRoot) => {
      assert.deepEqual(formFindings(root, sourceRoot), ["hand.tsx 손 폼 Checkbox"]);
    },
  );
});

test("고른 값을 넘기는 감싼 부품은 고름 칸으로 번지고, 고름 칸을 품기만 한 부품은 번지지 않는다", () => {
  withTree(
    {
      [THEME]: themeFile,
      "apps/web/src/app/(admin)/admin/x/components/option-select.tsx":
        "import { Select } from '@/shared/ui/select';\nexport function OptionSelect({ value, onValueChange }) { return <Select value={value} onValueChange={onValueChange} />; }\n",
      "apps/web/src/app/(admin)/admin/x/components/row-table.tsx":
        "import { Checkbox } from '@/shared/ui/checkbox';\nexport function RowTable({ selected, onSelect }) { return <Checkbox checked={selected} onCheckedChange={onSelect} />; }\n",
      "apps/web/src/app/(admin)/admin/x/components/band.tsx":
        "import { useState } from 'react';\nimport { OptionSelect } from './option-select';\nexport const B = ({ bulk }) => { const [m, setM] = useState('3'); return <div><OptionSelect value={m} onValueChange={setM} /><button onClick={() => bulk.mutate(m)}>연장</button></div>; };\n",
      "apps/web/src/app/(admin)/admin/x/components/screen.tsx":
        "import { useState } from 'react';\nimport { RowTable } from './row-table';\nexport const S = ({ drop }) => { const [rows, setRows] = useState(false); return <div><RowTable selected={rows} onSelect={setRows} /><button onClick={() => drop.mutate()}>지우기</button></div>; };\n",
    },
    (root, sourceRoot) => {
      assert.deepEqual(formFindings(root, sourceRoot), ["band.tsx 손 폼 OptionSelect"]);
    },
  );
});

test("입력 칸은 네임스페이스 import와 다른 모듈을 거친 재수출로 들여와도 잡는다", () => {
  withTree(
    {
      [THEME]: themeFile,
      "apps/web/src/app/(admin)/admin/x/components/space.tsx": "import * as UI from '@/shared/ui/input';\nexport const N = () => <UI.Input value='' />;\n",
      "apps/web/src/app/(admin)/admin/x/components/kit.ts": "export { Input as Field } from '@/shared/ui/input';\n",
      "apps/web/src/app/(admin)/admin/x/components/kit-local.ts": "import { Textarea } from '@/shared/ui/textarea';\nexport { Textarea };\n",
      "apps/web/src/app/(admin)/admin/x/components/through.tsx": "import { Field } from './kit';\nexport const T = () => <Field value='' />;\n",
      "apps/web/src/app/(admin)/admin/x/components/through-local.tsx": "import { Textarea } from './kit-local';\nexport const L = () => <Textarea value='' />;\n",
      "apps/web/src/app/(admin)/admin/x/components/space-search.tsx":
        "import * as UI from '@/shared/ui/input';\nexport const Q = () => <UI.Input type='search' aria-label='찾기' />;\n",
    },
    (root, sourceRoot) => {
      assert.deepEqual(formFindings(root, sourceRoot), ["space.tsx 글 칸 UI.Input", "through-local.tsx 글 칸 Textarea", "through.tsx 글 칸 Field"]);
    },
  );
});

test("날 input의 hidden·file은 글 칸으로 안내하지 않고, checkbox·radio는 고름 재료로 안내한다", () => {
  withTree(
    {
      [THEME]: themeFile,
      "apps/web/src/app/(admin)/admin/x/components/hidden.tsx": "export const H = () => <div><input type='hidden' value='1' /><input type='file' /></div>;\n",
      "apps/web/src/app/(admin)/admin/x/components/tick.tsx": "export const T = () => <input type='checkbox' />;\n",
      "apps/web/src/app/(admin)/admin/x/components/text.tsx": "export const X = () => <input type='text' />;\n",
    },
    (root, sourceRoot) => {
      assert.deepEqual(formFindings(root, sourceRoot), ["text.tsx 글 칸 input", "tick.tsx 고름 재료"]);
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

test("조사·굴러가는 숫자·움직임 라이브러리는 감싸는 곳 밖에서 import하면 잡고, lucide-react는 어디서도 잡는다", () => {
  withTree(
    {
      [THEME]: themeFile,
      // 감싸는 곳: 통과해야 한다.
      "apps/web/src/shared/lib/josa.ts": "import { josa } from 'es-hangul';\nvoid josa;\n",
      "apps/web/src/shared/ui/flow-number.tsx": "import NumberFlow from '@number-flow/react';\nvoid NumberFlow;\n",
      "apps/web/src/shared/ui/motion.tsx": "import { LazyMotion } from 'motion/react';\nexport { m } from 'motion/react';\nvoid LazyMotion;\n",
      "apps/web/src/shared/ui/motion-features-animation.ts": "export { domAnimation as default } from 'motion/react';\n",
      "apps/web/src/shared/ui/motion-features-layout.ts": "export { domMax as default } from 'motion/react';\n",
      // 일부러 어긴 자리: 화면이 라이브러리를 직접 부른다.
      "apps/web/src/app/(workspace)/home/_head/components/next-close.tsx": "import { josa } from 'es-hangul';\nvoid josa;\n",
      "apps/web/src/app/(workspace)/home/_head/components/count.tsx": "import NumberFlow from '@number-flow/react';\nvoid NumberFlow;\n",
      "apps/web/src/app/(workspace)/home/_head/components/lite.tsx": "import { define } from 'number-flow/lite';\nvoid define;\n",
      "apps/web/src/app/(workspace)/home/_board/components/rows.tsx": "import { motion } from 'motion/react';\nvoid motion;\n",
      "apps/web/src/app/(workspace)/home/_board/components/old.tsx": "import { motion } from 'framer-motion';\nvoid motion;\n",
      "apps/web/src/app/(workspace)/home/_board/components/lazy.tsx": "export const load = () => import('motion/react-m');\n",
      "apps/web/src/shared/ui/empty-icon.tsx": "import { Inbox } from 'lucide-react';\nvoid Inbox;\n",
      "apps/web/src/app/(workspace)/home/_board/components/required.tsx": "const flow = require('@number-flow/react');\nvoid flow;\n",
      "apps/web/src/app/(workspace)/home/_board/components/equals.ts": "import hangul = require('es-hangul');\nvoid hangul;\n",
      "apps/web/src/app/(workspace)/home/_board/components/typed.ts": "export type V = import('motion/react').Variants;\n",
      // 감싼 입구를 쓰는 화면과 시험 파일은 통과한다.
      "apps/web/src/app/(workspace)/home/_board/components/ok.tsx":
        "import { m } from '@/shared/ui/motion';\nimport { withJosa } from '@/shared/lib/josa';\nvoid m;\nvoid withJosa;\n",
      "apps/web/src/app/(workspace)/home/_board/components/rows.test.tsx": "import { motion } from 'motion/react';\nvoid motion;\n",
    },
    (root, sourceRoot) => {
      const findings = designTokenFindings(root, sourceRoot).filter((item) => item.rule === DESIGN_TOKEN_RULES.LIBRARY_OWNER);
      assert.deepEqual(findings.map((item) => item.path).sort(), [
        "apps/web/src/app/(workspace)/home/_board/components/equals.ts",
        "apps/web/src/app/(workspace)/home/_board/components/lazy.tsx",
        "apps/web/src/app/(workspace)/home/_board/components/old.tsx",
        "apps/web/src/app/(workspace)/home/_board/components/required.tsx",
        "apps/web/src/app/(workspace)/home/_board/components/rows.tsx",
        "apps/web/src/app/(workspace)/home/_board/components/typed.ts",
        "apps/web/src/app/(workspace)/home/_head/components/count.tsx",
        "apps/web/src/app/(workspace)/home/_head/components/lite.tsx",
        "apps/web/src/app/(workspace)/home/_head/components/next-close.tsx",
        "apps/web/src/shared/ui/empty-icon.tsx",
      ]);
      assert.match(findings.find((item) => item.path.endsWith("next-close.tsx")).reason, /shared\/lib\/josa\.ts/);
      assert.match(findings.find((item) => item.path.endsWith("empty-icon.tsx")).reason, /들이지 않습니다/);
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

test("움직임 라이브러리의 설정으로 가르는 길도 잡는다: NumberFlow의 기본값, 객체로 넘긴 reducedMotion, skipAnimations, not- 변형", () => {
  const flow = (props) => `import NumberFlow from '@number-flow/react';\nexport const N = () => <NumberFlow value={1} ${props}/>;\n`;
  withTree(
    {
      [THEME]: themeFile,
      "apps/web/src/shared/ui/default.tsx": flow(""),
      "apps/web/src/shared/ui/asked.tsx": flow("respectMotionPreference "),
      "apps/web/src/shared/ui/always.tsx": flow("respectMotionPreference={false} "),
      "apps/web/src/shared/ui/hook.tsx": "import { usePrefersReducedMotion } from '@number-flow/react';\nexport const H = () => usePrefersReducedMotion();\n",
      "apps/web/src/shared/ui/config.ts": "export const config = { reducedMotion: 'user' } as const;\n",
      "apps/web/src/shared/ui/skip.ts": "import { MotionGlobalConfig } from 'motion/react';\nMotionGlobalConfig.skipAnimations = true;\n",
      "apps/web/src/shared/ui/not.tsx": "export const N = 'not-motion-reduce:transition-transform';\n",
    },
    (root, sourceRoot) => {
      const findings = designTokenFindings(root, sourceRoot).filter((item) => item.rule === DESIGN_TOKEN_RULES.REDUCED_MOTION);
      assert.deepEqual(findings.map((item) => path.basename(item.path)).sort(), ["asked.tsx", "config.ts", "default.tsx", "hook.tsx", "not.tsx", "skip.ts"]);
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
