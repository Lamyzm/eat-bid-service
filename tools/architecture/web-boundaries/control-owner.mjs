/**
 * @module 책임: 누르고 고르는 부품(단추·라디오·드롭다운·팝오버·탭·셀렉트·툴팁 …)이 shadcn 부품(`apps/web/src/shared/ui`) 밖에서 손으로
 * 다시 지어지거나, 부품이 이미 그리는 펼침 화살표를 부르는 쪽이 한 번 더 그리는 자리를 찾는다. 옛 위반은 기준 목록에서 줄어들기만 한다(#1166·#1233).
 *
 * 사장님 규칙은 "모든 부품은 shadcn"이다(2026-12-20). 손 부품은 커서·hover·초점·키보드·흔들림을 부품마다 다시 맞춰야 해서, 운영에서
 * 화살표 두 개(조건 칩)·`cursor:auto` 분절 단추가 나왔다. 판정은 렌더된 화면이 아니라 소스의 JSX와 import를 본다 — 같은 꼴의 새 화면이
 * 생겨도 이름이 아니라 구조로 걸리게 하려는 것이다.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { codePointCompare, isTestOrFixture, normalizedPath } from "./policy.mjs";

export const CONTROL_OWNER_RULES = Object.freeze({
  HAND_MADE_CONTROL: "hand-made-control",
  // 손 부품과 뜻은 같지만 이름을 나눈다. 기준 목록은 이미 있는 규칙에 열쇠를 더할 수 없어(`grownKeys`) 지금 있는 native 단추를 실으려면 새 규칙이어야 한다.
  HAND_MADE_BUTTON: "hand-made-button",
  PRIMITIVE_IMPORT: "control-primitive-import",
  TRIGGER_EXTRA_ARROW: "trigger-extra-arrow",
});

// 지금 트리의 옛 위반은 컨셉 세션이 화면을 다시 지으며 지운다. 그 화면을 손보지 않으려고 기준 목록에 싣는다.
export const CONTROL_BASELINED_RULES = Object.freeze(new Set(Object.values(CONTROL_OWNER_RULES)));

export const CONTROL_OWNER_DIRECTORY = "apps/web/src/shared/ui/";

/** 손으로 지으면 shadcn 부품을 건너뛰는 역할이다. `button`·`link`·`group`·`table` 같은 구조 역할은 부품이 아니라 뜻이라 막지 않는다. */
export const CONTROL_ROLES = Object.freeze(
  new Set([
    "radio",
    "radiogroup",
    "checkbox",
    "switch",
    "tab",
    "tablist",
    "tabpanel",
    "listbox",
    "option",
    "combobox",
    "menu",
    "menubar",
    "menuitem",
    "menuitemradio",
    "menuitemcheckbox",
    "tooltip",
    "slider",
    "spinbutton",
  ]),
);

// native `<input type=…>` 가운데 shadcn 부품(RadioGroup·Checkbox·Slider)이 있는 꼴이다.
const CONTROL_INPUT_TYPES = new Set(["radio", "checkbox", "range"]);
// 부품의 원재료다. shared/ui 밖에서 직접 쓰면 그 부품이 정한 커서·초점·화살표를 우회한다.
const PRIMITIVE_SPECIFIER = /^(?:@base-ui\/react(?:\/.*)?|@radix-ui\/.+|radix-ui(?:\/.*)?|cmdk|@headlessui\/.+|react-select(?:\/.*)?|vaul)$/;
// 스스로 펼침 화살표(⌄·↕)를 그리는 shadcn 트리거다. 안에 화살표 아이콘을 또 넣으면 화살표가 둘이 된다.
// PopoverTrigger는 `appearance='plain'`일 때만 화살표를 그리지 않는다(`shared/ui/popover.tsx`).
const ARROW_TRIGGERS = new Set(["PopoverTrigger", "SelectTrigger", "ComboboxTrigger", "NavigationMenuTrigger", "NativeSelect"]);
const ARROW_ICON = /(?:chevron|selector|caret|arrowDown|arrowsUpDown|ArrowDown|Selector|Chevron|Caret)/;

/**
 * native `<button>`을 쓸 수밖에 없는 파일. 루트 레이아웃이 깨졌을 때 Next가 그 레이아웃 대신 그리는 화면이라 `globals.css`와 토큰이 실리지
 * 않는다. 공용 `Button`은 클래스만 붙은 맨 단추로 나온다. 다른 오류 화면(`error.tsx`)은 레이아웃 안에서 그려지므로 `Button`을 쓴다.
 */
const UNSTYLED_FILES = new Set(["apps/web/src/app/global-error.tsx"]);

function walkFiles(directory) {
  const out = [];
  const visit = (entry) => {
    if (!existsSync(entry)) return;
    if (statSync(entry).isDirectory()) {
      if (!["node_modules", ".next", "dist", "coverage"].includes(path.basename(entry))) for (const child of readdirSync(entry)) visit(path.join(entry, child));
    } else if (/\.[cm]?tsx?$/i.test(entry) && !/\.d\.ts$/i.test(entry) && !isTestOrFixture(entry)) out.push(entry);
  };
  visit(directory);
  return out.sort(codePointCompare);
}

function tagName(node, sourceFile) {
  return node.tagName.getText(sourceFile);
}

/** JSX 속성의 글자값. `role='tab'`·`role={'tab'}`·`role={cond ? 'tab' : undefined}`의 가지 글자까지 모은다. */
function attributeLiterals(attributes, name) {
  const out = [];
  for (const property of attributes.properties) {
    if (!ts.isJsxAttribute(property) || property.name.getText() !== name || property.initializer === undefined) continue;
    const collect = (expression) => {
      if (expression === undefined) return;
      if (ts.isStringLiteralLike(expression)) out.push(expression.text);
      else if (ts.isJsxExpression(expression)) collect(expression.expression);
      else if (ts.isParenthesizedExpression(expression)) collect(expression.expression);
      else if (ts.isConditionalExpression(expression)) {
        collect(expression.whenTrue);
        collect(expression.whenFalse);
      } else if (ts.isBinaryExpression(expression)) {
        collect(expression.left);
        collect(expression.right);
      }
    };
    collect(property.initializer);
  }
  return out;
}

function isIntrinsic(name) {
  return /^[a-z]/.test(name);
}

/** 트리거 바로 안의 화살표 아이콘(`<Icons.chevronDown/>`·`<IconChevronDown/>`·`<ChevronDownIcon/>`)을 찾는다. */
function extraArrowChild(element, sourceFile) {
  for (const child of element.children) {
    const opening = ts.isJsxElement(child) ? child.openingElement : ts.isJsxSelfClosingElement(child) ? child : undefined;
    if (opening === undefined) continue;
    const name = tagName(opening, sourceFile);
    if (!isIntrinsic(name) && /icon/i.test(name) && ARROW_ICON.test(name)) return name;
  }
  return undefined;
}

export function controlOwnerFindings(root, sourceRoot) {
  const findings = [];
  const add = (rule, displayPath, reason) => findings.push({ rule, path: displayPath, kind: "SourceFile", reason, key: displayPath });
  for (const file of walkFiles(sourceRoot)) {
    const displayPath = normalizedPath(root, file);
    if (displayPath.startsWith(CONTROL_OWNER_DIRECTORY)) continue;
    const text = readFileSync(file, "utf8");
    const sourceFile = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const seen = new Set();
    const once = (rule, reason) => {
      if (seen.has(rule)) return;
      seen.add(rule);
      add(rule, displayPath, reason);
    };
    const visit = (node) => {
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) {
        if (PRIMITIVE_SPECIFIER.test(node.moduleSpecifier.text)) {
          once(CONTROL_OWNER_RULES.PRIMITIVE_IMPORT, `부품 원재료('${node.moduleSpecifier.text}')는 shared/ui의 shadcn 부품만 import합니다. 화면은 그 부품을 씁니다(#1166).`);
        }
        return;
      }
      const opening = ts.isJsxElement(node) ? node.openingElement : ts.isJsxSelfClosingElement(node) ? node : undefined;
      if (opening !== undefined) {
        const name = tagName(opening, sourceFile);
        if (name === "select" || name === "datalist") {
          once(CONTROL_OWNER_RULES.HAND_MADE_CONTROL, `native <${name}>를 화면에서 직접 쓰지 않습니다. shared/ui의 Select·Combobox를 씁니다(#1166).`);
        }
        if (name === "input" && attributeLiterals(opening.attributes, "type").some((type) => CONTROL_INPUT_TYPES.has(type))) {
          once(CONTROL_OWNER_RULES.HAND_MADE_CONTROL, "native radio·checkbox·range input을 화면에서 직접 쓰지 않습니다. shared/ui의 RadioGroup·Checkbox·Slider를 씁니다(#1166).");
        }
        if (name === "button" && !UNSTYLED_FILES.has(displayPath)) {
          once(CONTROL_OWNER_RULES.HAND_MADE_BUTTON, "native <button>을 화면에서 직접 쓰지 않습니다. shared/ui의 Button(글자만 있으면 variant='link'·'ghost')이나 그 자리의 부품(Toggle·Tabs …)을 씁니다(#1233).");
        }
        const role = attributeLiterals(opening.attributes, "role").find((value) => CONTROL_ROLES.has(value));
        if (isIntrinsic(name) && role !== undefined) {
          once(CONTROL_OWNER_RULES.HAND_MADE_CONTROL, `role='${role}'를 단 <${name}>로 부품을 손으로 짓지 않습니다. 같은 일을 하는 shadcn 부품(shared/ui)을 씁니다(#1166).`);
        }
        if (ts.isJsxElement(node) && ARROW_TRIGGERS.has(name) && !attributeLiterals(opening.attributes, "appearance").includes("plain")) {
          const icon = extraArrowChild(node, sourceFile);
          if (icon !== undefined) {
            once(CONTROL_OWNER_RULES.TRIGGER_EXTRA_ARROW, `${name}는 펼침 화살표를 스스로 그립니다. 안에 <${icon}>를 또 넣으면 화살표가 둘이 됩니다(운영 조건 칩, #1166).`);
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sourceFile);
  }
  return findings.sort((left, right) => codePointCompare(`${left.rule}\0${left.path}`, `${right.rule}\0${right.path}`));
}
