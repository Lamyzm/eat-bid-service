/**
 * @module 책임: Web source 파일마다 줄·상태·effect·hook 호출·hook이 돌려주는 칸·삼항 깊이·props·boolean props를 세어
 * 리팩터링 대상을 고르는 표로 낸다. 숫자는 대상을 고르는 단서이고 판정은 `eatbid-component-design` 스킬의 네 층과 질문으로 한다.
 *
 * gate가 아니라 보고다(#870 판정). 300줄 한 선만 `lint:web-boundaries`의 `source-file-size`가 막고(AGENTS 18), 이 표는 같은
 * 줄 셈(`physicalLineCount`)과 같은 waiver 표지를 읽어 그 선과 어긋나지 않게 보여 줄 뿐이다. 신호에 실패를 걸면 숫자를
 * 낮추려고 쪼개는 일이 생기고, 그것이 god hook(조립 파일은 줄고 hook 하나가 다 떠안는 꼴)을 만든다.
 *
 * 쓰는 법: pnpm report:web-complexity -- "apps/web/src/app/(admin)"
 *          옛 커밋과 견주기: pnpm report:web-complexity -- --ref origin/main "apps/web/src/app/(admin)"
 *          모두 보기 --top 0, 기계용 --json
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { MAX_SOURCE_LINES, physicalLineCount } from "../architecture/web-boundaries/policy.mjs";

/**
 * 이 값에 닿으면 신호 하나. 금지선이 아니라 "여기부터 들여다본다"는 단서다. 삼항 2·boolean 4는 스킬의 냄새 표
 * ("삼항이 두 단 이상 겹친다", "boolean prop이 셋을 넘으면")와 같은 말을 하게 맞췄다. 줄 250은 300줄 선 앞에서 미리 보려는 값이다.
 */
export const HINTS = Object.freeze({
  lines: 250,
  state: 5,
  effects: 3,
  hookCalls: 8,
  hookReturns: 8,
  ternary: 2,
  props: 10,
  booleanProps: 4,
});

const STATE_HOOKS = new Set(["useState", "useReducer"]);
const EFFECT_HOOKS = new Set(["useEffect", "useLayoutEffect"]);
const SIZE_WAIVER = /@boundary-waiver\s+source-file-size\b/;
const CODE_FILE = /\.(ts|tsx)$/;
const SKIP_FILE = /(\.test\.|\.spec\.|\.d\.ts$|\/__fixtures__\/|\/e2e\/|\/test\/)/;

const isComponentName = (name) => /^[A-Z]/.test(name);
const isHookName = (name) => /^use[A-Z]/.test(name);

function calleeName(expression) {
  if (ts.isIdentifier(expression)) return expression.text;
  if (ts.isPropertyAccessExpression(expression)) return expression.name.text;
  return null;
}

/** 함수 노드의 이름 — 선언이면 제 이름, `const X = () => …`면 변수 이름 */
function functionName(node) {
  if ((ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node)) && node.name) return node.name.text;
  const parent = node.parent;
  if (parent && ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)) return parent.name.text;
  return null;
}

/** 이 파일에서 이름으로 선언한 객체 형의 칸 — props를 이름 있는 형으로 받아도 세려고 */
function localTypes(sourceFile) {
  const types = new Map();
  for (const statement of sourceFile.statements) {
    if (ts.isInterfaceDeclaration(statement)) types.set(statement.name.text, { members: statement.members });
    if (ts.isTypeAliasDeclaration(statement)) types.set(statement.name.text, { type: statement.type });
  }
  return types;
}

function membersOf(type, types, seen = new Set()) {
  if (!type) return [];
  if (ts.isTypeLiteralNode(type)) return [...type.members];
  if (ts.isParenthesizedTypeNode(type)) return membersOf(type.type, types, seen);
  if (ts.isIntersectionTypeNode(type) || ts.isUnionTypeNode(type)) return type.types.flatMap((part) => membersOf(part, types, seen));
  if (ts.isTypeReferenceNode(type) && ts.isIdentifier(type.typeName)) {
    const name = type.typeName.text;
    // Readonly<P>처럼 감싼 형은 안의 형을 센다
    if (type.typeArguments?.length === 1 && (name === "Readonly" || name === "Partial")) return membersOf(type.typeArguments[0], types, seen);
    if (seen.has(name)) return [];
    seen.add(name);
    const local = types.get(name);
    if (!local) return [];
    return local.members ? [...local.members] : membersOf(local.type, types, seen);
  }
  return [];
}

const isBooleanType = (type) =>
  Boolean(type) && (type.kind === ts.SyntaxKind.BooleanKeyword || (ts.isUnionTypeNode(type) && type.types.some(isBooleanType)));

/** 첫 인자의 칸 수(구조 분해한 이름과 형의 칸 가운데 많은 쪽)와 그 가운데 boolean 칸 수 */
function propsOf(fn, types) {
  const param = fn.parameters[0];
  if (!param) return { props: 0, booleanProps: 0 };
  const byName = new Map();
  for (const member of membersOf(param.type, types)) {
    const name = member.name && (ts.isIdentifier(member.name) || ts.isStringLiteral(member.name)) ? member.name.text : null;
    if (name !== null && !byName.has(name)) byName.set(name, member);
  }
  const destructured = ts.isObjectBindingPattern(param.name) ? param.name.elements.length : 0;
  const members = [...byName.values()];
  return {
    props: Math.max(destructured, members.length),
    booleanProps: members.filter((member) => ts.isPropertySignature(member) && isBooleanType(member.type)).length,
  };
}

/** hook이 돌려주는 객체 literal의 칸 수 가운데 가장 큰 값 — 칸이 많으면 god hook을 의심한다 */
function hookReturnWidth(fn) {
  let widest = 0;
  const measureReturned = (expression) => {
    let current = expression;
    while (current && (ts.isParenthesizedExpression(current) || ts.isAsExpression(current) || ts.isSatisfiesExpression?.(current))) current = current.expression;
    if (current && ts.isObjectLiteralExpression(current)) widest = Math.max(widest, current.properties.length);
  };
  if (fn.body && !ts.isBlock(fn.body)) measureReturned(fn.body);
  const visit = (node) => {
    // 안쪽 함수의 return은 이 hook의 반환이 아니다
    if (node !== fn && ts.isFunctionLike(node)) return;
    if (ts.isReturnStatement(node)) measureReturned(node.expression);
    ts.forEachChild(node, visit);
  };
  if (fn.body && ts.isBlock(fn.body)) ts.forEachChild(fn.body, visit);
  return widest;
}

const resetsTernaryDepth = (node) =>
  ts.isFunctionLike(node) || ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node);

/** 삼항 안 삼항의 가장 깊은 겹 — 함수와 JSX 요소 안은 새로 센다(갈래 JSX의 자식 안 조건부 그리기는 겹으로 보지 않는다) */
function ternaryDepth(sourceFile) {
  let deepest = 0;
  const visit = (node, depth) => {
    const here = ts.isConditionalExpression(node) ? depth + 1 : depth;
    deepest = Math.max(deepest, here);
    ts.forEachChild(node, (child) => visit(child, resetsTernaryDepth(child) ? 0 : here));
  };
  visit(sourceFile, 0);
  return deepest;
}

/** 글 하나를 센다 */
export function measure(source, filename) {
  const sourceFile = ts.createSourceFile(filename, source, ts.ScriptTarget.Latest, true, filename.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const types = localTypes(sourceFile);
  const row = {
    lines: physicalLineCount(source),
    state: 0,
    effects: 0,
    hookCalls: 0,
    hookReturns: 0,
    ternary: ternaryDepth(sourceFile),
    props: 0,
    booleanProps: 0,
    waiver: SIZE_WAIVER.test(source),
  };
  const visit = (node) => {
    if (ts.isCallExpression(node)) {
      const name = calleeName(node.expression);
      if (name && STATE_HOOKS.has(name)) row.state += 1;
      if (name && EFFECT_HOOKS.has(name)) row.effects += 1;
      if (name && isHookName(name)) row.hookCalls += 1;
    }
    if (ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node)) {
      const name = functionName(node);
      if (name && (isComponentName(name) || isHookName(name))) {
        const { props, booleanProps } = propsOf(node, types);
        row.props = Math.max(row.props, props);
        row.booleanProps = Math.max(row.booleanProps, booleanProps);
      }
      if (name && isHookName(name)) row.hookReturns = Math.max(row.hookReturns, hookReturnWidth(node));
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return row;
}

/** 신호(단서 값에 닿은 칸) 이름들 */
export function signalsOf(row) {
  return Object.entries(HINTS)
    .filter(([key, hint]) => row[key] >= hint)
    .map(([key]) => key);
}

export const isCodeFile = (file) => CODE_FILE.test(file) && !SKIP_FILE.test(`/${file}`);

function walkDirectory(directory, out) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules" && entry.name !== ".next") walkDirectory(full, out);
    } else out.push(full);
  }
  return out;
}

function readWorkingTree(targets) {
  const files = [];
  for (const target of targets) {
    const all = statSync(target).isDirectory() ? walkDirectory(target, []) : [target];
    for (const file of all) {
      const relative = path.relative(process.cwd(), file).split(path.sep).join("/");
      if (isCodeFile(relative)) files.push([relative, readFileSync(file, "utf8")]);
    }
  }
  return files;
}

/** 옛 커밋의 파일 — 셸 없이 git을 불러 괄호 든 route group 경로를 그대로 넘긴다 */
function readAtRef(ref, targets) {
  const listed = execFileSync("git", ["ls-tree", "-r", "--name-only", ref, "--", ...targets], { encoding: "utf8" });
  return listed
    .split("\n")
    .filter((file) => file && isCodeFile(file))
    .map((file) => [file, execFileSync("git", ["show", `${ref}:${file}`], { encoding: "utf8", maxBuffer: 1 << 26 })]);
}

/** 신호가 많은 차례, 같으면 긴 차례, 그다음 경로 차례(표가 실행마다 같게) */
export function rank(rows) {
  return [...rows].sort((a, b) => b.signals.length - a.signals.length || b.lines - a.lines || a.path.localeCompare(b.path));
}

export function parseArgs(argv) {
  const options = { ref: null, top: 30, json: false, paths: [] };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;
    if (arg === "--ref") options.ref = argv[++index];
    else if (arg === "--top") options.top = Number(argv[++index]);
    else if (arg === "--json") options.json = true;
    else options.paths.push(arg);
  }
  if (!options.paths.length) options.paths.push("apps/web/src");
  return options;
}

const cell = (row, key) => (row[key] >= HINTS[key] ? `**${row[key]}**` : String(row[key]));

function sizeColumn(row) {
  if (row.lines > MAX_SOURCE_LINES) return row.waiver ? "waiver" : "넘음";
  return row.waiver ? "waiver(지울 것)" : "";
}

export function table(rows, top) {
  const shown = top > 0 ? rows.slice(0, top) : rows;
  const out = [
    `| 파일 | 줄 | 상태 | effect | hook 호출 | hook 반환 칸 | 삼항 깊이 | props | boolean props | 신호 | ${MAX_SOURCE_LINES}줄 |`,
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |",
  ];
  for (const row of shown) {
    out.push(
      `| \`${row.path}\` | ${cell(row, "lines")} | ${cell(row, "state")} | ${cell(row, "effects")} | ${cell(row, "hookCalls")} | ${cell(row, "hookReturns")} | ${cell(row, "ternary")} | ${cell(row, "props")} | ${cell(row, "booleanProps")} | ${row.signals.length} | ${sizeColumn(row)} |`,
    );
  }
  return out.join("\n");
}

export function report(files) {
  return rank(
    files.map(([file, source]) => {
      const row = { path: file, ...measure(source, file) };
      return { ...row, signals: signalsOf(row) };
    }),
  );
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const files = options.ref ? readAtRef(options.ref, options.paths) : readWorkingTree(options.paths);
  const rows = report(files);
  if (options.json) {
    console.log(JSON.stringify(rows, null, 2));
    return;
  }
  const total = rows.reduce((sum, row) => sum + row.lines, 0);
  const flagged = rows.filter((row) => row.signals.length >= 2).length;
  console.log(`${options.ref ? `${options.ref}의 ` : ""}${options.paths.join(" · ")} — 코드 파일 ${rows.length}개 · ${total}줄 · 신호 둘 이상 ${flagged}개`);
  console.log(
    `굵은 칸은 단서 값에 닿은 것(줄 ${HINTS.lines}·상태 ${HINTS.state}·effect ${HINTS.effects}·hook 호출 ${HINTS.hookCalls}·hook 반환 칸 ${HINTS.hookReturns}·삼항 ${HINTS.ternary}·props ${HINTS.props}·boolean ${HINTS.booleanProps}). 판정은 eatbid-component-design 스킬로 한다.\n`,
  );
  console.log(table(rows, options.top));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
