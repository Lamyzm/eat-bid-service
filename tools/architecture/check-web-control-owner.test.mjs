import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { CONTROL_OWNER_RULES, controlOwnerFindings } from "./web-boundaries/control-owner.mjs";
import { inspectWebBoundaries } from "./web-boundaries/inspect.mjs";

function withTree(files, run) {
  const root = mkdtempSync(path.join(tmpdir(), "eatbid-control-owner-"));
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

async function withTreeAsync(files, run) {
  const root = mkdtempSync(path.join(tmpdir(), "eatbid-control-owner-"));
  try {
    for (const [relativePath, contents] of Object.entries(files)) {
      const target = path.join(root, relativePath);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, contents, "utf8");
    }
    return await run(root, path.join(root, "apps", "web", "src"));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const rulesOf = (findings, filePath) => findings.filter((item) => item.path === filePath).map((item) => item.rule).sort();

test("화면에서 native select와 role=radio를 단 span을 손 부품으로 잡는다", () => {
  withTree(
    {
      "apps/web/src/app/(workspace)/a/_x/components/pick.tsx": "export const A = () => <select><option>1년</option></select>;\n",
      "apps/web/src/app/(workspace)/a/_x/components/seg.tsx":
        "export const B = ({ on }: { on: boolean }) => <div role='radiogroup'><span role={on ? 'radio' : undefined} aria-checked={on}>공고별 점</span></div>;\n",
      "apps/web/src/app/(workspace)/a/_x/components/check.tsx": "export const C = () => <input type='checkbox' />;\n",
    },
    (root, sourceRoot) => {
      const findings = controlOwnerFindings(root, sourceRoot);
      for (const file of ["pick.tsx", "seg.tsx", "check.tsx"]) {
        assert.deepEqual(rulesOf(findings, `apps/web/src/app/(workspace)/a/_x/components/${file}`), [CONTROL_OWNER_RULES.HAND_MADE_CONTROL]);
      }
    },
  );
});

test("shared/ui 안의 shadcn 부품과 구조 역할(button·table·group)은 잡지 않는다", () => {
  withTree(
    {
      "apps/web/src/shared/ui/native-select.tsx": "import { Select } from '@base-ui/react/select';\nexport const S = () => <select data-slot='native-select' />;\nvoid Select;\n",
      "apps/web/src/shared/ui/radio-group.tsx": "export const R = () => <span role='radio' />;\n",
      "apps/web/src/app/(workspace)/a/_x/components/table.tsx":
        "export const T = () => <div role='table'><div role='row'><span role='cell'>x</span></div><div role='group' /><div role='button' /></div>;\n",
      "apps/web/src/app/(workspace)/a/_x/components/text.tsx": "export const T = () => <input type='text' />;\n",
    },
    (root, sourceRoot) => {
      assert.deepEqual(controlOwnerFindings(root, sourceRoot), []);
    },
  );
});

test("화면과 capability의 native button을 잡고, 부품에 render로 넘긴 것도 잡는다", () => {
  withTree(
    {
      "apps/web/src/app/(workspace)/a/_x/components/plain.tsx": "export const A = () => <button type='button'>지우기</button>;\n",
      "apps/web/src/capabilities/c/components/given.tsx": "export const B = () => <TableRow render={<button type='button' />}>줄</TableRow>;\n",
      "apps/web/src/app/(workspace)/a/_x/components/part.tsx": "export const C = () => <Button variant='ghost'>지우기</Button>;\n",
      "apps/web/src/shared/ui/button.tsx": "export const Button = () => <button data-slot='button' />;\n",
    },
    (root, sourceRoot) => {
      const findings = controlOwnerFindings(root, sourceRoot);
      assert.deepEqual(
        findings.map((item) => [item.rule, item.path]),
        [
          [CONTROL_OWNER_RULES.HAND_MADE_BUTTON, "apps/web/src/app/(workspace)/a/_x/components/plain.tsx"],
          [CONTROL_OWNER_RULES.HAND_MADE_BUTTON, "apps/web/src/capabilities/c/components/given.tsx"],
        ],
      );
      assert.match(findings[0].reason, /Button/u);
    },
  );
});

test("전역 css가 실리지 않는 global-error만 native button을 쓸 수 있고, 같은 이름이라도 다른 자리는 잡는다", () => {
  const source = "export default function GlobalError() { return <button type='button'>다시 시도</button>; }\n";
  withTree(
    { "apps/web/src/app/global-error.tsx": source, "apps/web/src/app/(workspace)/a/_components/global-error.tsx": source, "apps/web/src/app/(workspace)/error.tsx": source },
    (root, sourceRoot) => {
      assert.deepEqual(
        controlOwnerFindings(root, sourceRoot).map((item) => item.path),
        ["apps/web/src/app/(workspace)/a/_components/global-error.tsx", "apps/web/src/app/(workspace)/error.tsx"],
      );
    },
  );
});

test("화면이 Base UI·cmdk 원재료를 직접 import하면 잡는다", () => {
  withTree(
    {
      "apps/web/src/app/(workspace)/a/_x/components/pop.tsx": "import { Popover } from '@base-ui/react/popover';\nvoid Popover;\n",
      "apps/web/src/capabilities/c/components/cmd.tsx": "import { Command } from 'cmdk';\nvoid Command;\n",
    },
    (root, sourceRoot) => {
      const findings = controlOwnerFindings(root, sourceRoot);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/(workspace)/a/_x/components/pop.tsx"), [CONTROL_OWNER_RULES.PRIMITIVE_IMPORT]);
      assert.deepEqual(rulesOf(findings, "apps/web/src/capabilities/c/components/cmd.tsx"), [CONTROL_OWNER_RULES.PRIMITIVE_IMPORT]);
    },
  );
});

test("화살표를 스스로 그리는 트리거 안에 화살표 아이콘을 또 넣으면 잡고, plain 트리거와 화살표 없는 메뉴 트리거는 잡지 않는다", () => {
  withTree(
    {
      "apps/web/src/app/(workspace)/a/_x/components/chip.tsx": [
        "export const A = () => (",
        "  <PopoverTrigger appearance='bare'>",
        "    <span>1년 · 하한율 90%</span>",
        "    <Icons.chevronDown aria-hidden />",
        "  </PopoverTrigger>",
        ");",
      ].join("\n"),
      "apps/web/src/app/(workspace)/a/_x/components/plain.tsx":
        "export const B = () => <PopoverTrigger appearance='plain'><Icons.chevronDown /></PopoverTrigger>;\n",
      "apps/web/src/app/(workspace)/a/_x/components/menu.tsx":
        "export const C = () => <DropdownMenuTrigger>지난 리포트<Icons.chevronDown /></DropdownMenuTrigger>;\n",
      "apps/web/src/app/(workspace)/a/_x/components/select.tsx":
        "export const D = () => <SelectTrigger><SelectValue /><IconSelector /></SelectTrigger>;\n",
    },
    (root, sourceRoot) => {
      const findings = controlOwnerFindings(root, sourceRoot);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/(workspace)/a/_x/components/chip.tsx"), [CONTROL_OWNER_RULES.TRIGGER_EXTRA_ARROW]);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/(workspace)/a/_x/components/select.tsx"), [CONTROL_OWNER_RULES.TRIGGER_EXTRA_ARROW]);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/(workspace)/a/_x/components/plain.tsx"), []);
      assert.deepEqual(rulesOf(findings, "apps/web/src/app/(workspace)/a/_x/components/menu.tsx"), []);
    },
  );
});

test("기준 목록에 없는 새 손 부품은 lint:web-boundaries를 실패시키고, 목록에 있으면 옛 위반으로 센다", async () => {
  const files = { "apps/web/src/app/(workspace)/a/_x/components/pick.tsx": "export const A = () => <select />;\n" };
  await withTreeAsync(files, async (root, sourceRoot) => {
    const fresh = await inspectWebBoundaries({ repoRoot: root, sourceRoot, changedPaths: undefined, baseline: new Map() });
    assert.deepEqual(fresh.findings.map((item) => item.rule), [CONTROL_OWNER_RULES.HAND_MADE_CONTROL]);
    const kept = await inspectWebBoundaries({
      repoRoot: root,
      sourceRoot,
      changedPaths: undefined,
      baseline: new Map([[CONTROL_OWNER_RULES.HAND_MADE_CONTROL, new Set(["apps/web/src/app/(workspace)/a/_x/components/pick.tsx"])]]),
    });
    assert.deepEqual(kept.findings, []);
    assert.equal(kept.baselined.length, 1);
  });
});
