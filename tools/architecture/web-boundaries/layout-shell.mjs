/**
 * @module 책임: Web 셸·화면 틀이 브라우저 대신 높이·폭을 손으로 계산하거나 확대·당겨서 새로고침·가로 스크롤 동작을 깨는 글자값을
 * 찾는다(가이드 R46 레이아웃 줄, #569). 옛 위반 없이 0에서 시작하므로 기준 목록에 싣지 않고 언제나 그 자리에서 실패한다.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { codePointCompare, isTestOrFixture, normalizedPath } from "./policy.mjs";

export const LAYOUT_SHELL_RULES = Object.freeze({
  VIEWPORT_HEIGHT_UNIT: "viewport-height-unit",
  JS_VIEWPORT_MEASURE: "js-viewport-measure",
  ZOOM_LOCK: "zoom-lock",
  OVERFLOW_X_HIDDEN: "overflow-x-hidden",
  OVERSCROLL_NONE: "overscroll-none",
  MANUAL_LINE_BREAK: "manual-line-break",
  INLINE_HTML: "inline-html",
  FRAME_HAND_WIDTH: "frame-hand-width",
});

// 주소창이 접히고 펴질 때 `100vh`·`h-screen`은 화면보다 길어 아래가 잘린다. 셸은 `min-h-dvh`, 고정 높이 셸은 `h-dvh`를 쓴다.
// `calc(100dvh - 69px)`처럼 머리 높이를 숫자로 빼면 머리가 바뀔 때 어긋나므로 CSS 변수 하나(`--workspace-header-height`)만 뺀다.
const VIEWPORT_HEIGHT = /(?:^|[\s:'"`!(])(?:min-|max-)?h-screen(?![\w-])|\b100vh\b|--vh\b|calc\(\s*100d?vh\s*-\s*\d/;
// 폭·높이를 재서 화면을 바꾸면 서버 그림과 첫 그림이 어긋난다. 보이고 숨기기는 `hidden md:block`, 부모 폭은 `@container`가 한다.
const MEASURE_PROPERTIES = new Set(["innerWidth", "innerHeight", "offsetHeight", "offsetWidth", "clientWidth", "clientHeight"]);
const ZOOM_LOCK = /\buserScalable\b|\bmaximumScale\b|user-scalable\s*=\s*no|maximum-scale\s*=\s*1(?![\d.])/;
// `overflow-x-hidden`은 스크롤 상자를 만들어 안쪽 sticky를 깬다. 팝업 목록(shadcn 부품)처럼 스스로 스크롤하는 상자만 허용한다.
const OVERFLOW_X_HIDDEN = /(?:^|[\s:'"`!])overflow-x-hidden(?![\w-])|overflow-x\s*:\s*hidden/;
const OVERFLOW_X_HIDDEN_OWNERS = /^apps\/web\/src\/shared\/ui\//;
// body·셸에 `overscroll-none`을 걸면 휴대폰에서 당겨서 새로고침이 죽는다. 안쪽 패널은 `overscroll-contain`을 쓴다.
const OVERSCROLL_NONE = /(?:^|[\s:'"`!])overscroll-(?:[xy]-)?none(?![\w-])|overscroll-behavior(?:-[xy])?\s*:\s*none/;
// 명암을 첫 paint 전에 맞추는 inline script 하나만 루트 layout에 둔다. 다른 자리의 HTML 문자열은 XSS 길이다.
const INLINE_HTML_OWNERS = new Set(["apps/web/src/app/layout.tsx"]);
// 화면 틀 파일이 폭을 손으로 정하면 폭 종류가 셋을 넘어 넓은 창에서 화면을 옮길 때마다 내용 폭과 제목이 튄다(가이드 P16, #569).
// 폭은 `PageFrame`의 width가 고른다. 긴 글 한 단을 40em 안팎으로 묶는 `max-w-prose`만 줄 길이 규칙이라 허용한다.
const FRAME_FILE = /^apps\/web\/src\/app\/(?:.*\/)?(?:page|layout|[\w-]+-frame)\.tsx$/;
const FRAME_HAND_WIDTH = /(?:^|[\s:'"`!])(?:max-w-(?!prose(?![\w-]))[\w[\]().-]+|mx-auto|w-\[\d[^\]]*\])(?![\w-])/;

function walkFiles(directory, accept) {
  const out = [];
  const visit = (entry) => {
    if (!existsSync(entry)) return;
    if (statSync(entry).isDirectory()) {
      if (!["node_modules", ".next", "dist", "coverage"].includes(path.basename(entry))) for (const child of readdirSync(entry)) visit(path.join(entry, child));
    } else if (accept(entry)) out.push(entry);
  };
  visit(directory);
  return out.sort(codePointCompare);
}

// 첫 방문 랜딩의 표시용 큰 제목은 디자이너가 줄 위치를 정하는 관례라 `<br>`을 허용한다(총괄 승인, #569). 그 경로의 표제 요소 안만 빼고 업무 화면은 그대로 본다.
const DISPLAY_HEADING_BREAK_OWNER = /^apps\/web\/src\/app\/\(landing\)\//;
const DISPLAY_HEADINGS = new Set(["h1", "h2", "h3", "LandingTitle"]);

/** `<br>`을 감싼 가장 가까운 JSX 요소의 이름이다. 표제 안의 줄 나눔인지 가를 때만 쓴다. */
function enclosingJsxTag(node, sourceFile) {
  for (let current = node.parent; current; current = current.parent) {
    if (ts.isJsxElement(current)) return current.openingElement.tagName.getText(sourceFile);
  }
  return undefined;
}

/** 사람이 쓴 글자값과, 폭을 재는 속성 접근·`<br>`·HTML 문자열 주입 자리를 모은다. 주석은 보지 않는다. */
function scanTypeScript(file, text, { allowHeadingBreak = false } = {}) {
  const kind = file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sourceFile = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
  const strings = [];
  const measures = new Set();
  let lineBreak = false;
  let innerHtml = false;
  const visit = (node) => {
    if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node) || ts.isJsxText(node)) strings.push(node.text);
    if (ts.isPropertyAccessExpression(node) && MEASURE_PROPERTIES.has(node.name.text)) measures.add(node.name.text);
    if ((ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) && node.tagName.getText(sourceFile) === "br") {
      if (!(allowHeadingBreak && DISPLAY_HEADINGS.has(enclosingJsxTag(node, sourceFile)))) lineBreak = true;
    }
    if (ts.isJsxAttribute(node) && node.name.getText(sourceFile) === "dangerouslySetInnerHTML") innerHtml = true;
    if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.name) && ["userScalable", "maximumScale"].includes(node.name.text)) strings.push(node.name.text);
    // React style 객체(`overflowX: 'hidden'`·`overscrollBehavior: 'none'`)는 클래스 글자값과 같은 뜻이라 CSS 꼴로 바꿔 같은 규칙에 태운다.
    if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.name) && ts.isStringLiteralLike(node.initializer)) {
      const cssName = node.name.text.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
      if (/^(?:overflow-x|overscroll-behavior(?:-[xy])?)$/.test(cssName)) strings.push(`${cssName}: ${node.initializer.text}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return { strings, measures, lineBreak, innerHtml };
}

export function layoutShellFindings(root, sourceRoot) {
  const findings = [];
  const add = (rule, displayPath, reason) => findings.push({ rule, path: displayPath, kind: "SourceFile", reason, key: displayPath });
  const files = walkFiles(sourceRoot, (entry) => /\.(?:[cm]?tsx?|css)$/i.test(entry) && !/\.d\.ts$/i.test(entry) && !isTestOrFixture(entry));
  for (const file of files) {
    const displayPath = normalizedPath(root, file);
    const text = readFileSync(file, "utf8");
    const isCss = file.endsWith(".css");
    const scanned = isCss
      ? { strings: [text.replace(/\/\*[\s\S]*?\*\//g, "")], measures: new Set(), lineBreak: false, innerHtml: false }
      : scanTypeScript(file, text, { allowHeadingBreak: DISPLAY_HEADING_BREAK_OWNER.test(displayPath) });
    const has = (pattern) => scanned.strings.some((value) => pattern.test(value));

    if (has(VIEWPORT_HEIGHT)) add(LAYOUT_SHELL_RULES.VIEWPORT_HEIGHT_UNIT, displayPath, "화면 높이는 `min-h-dvh`(셸)·`h-dvh`(고정 셸)·`min-h-svh`(첫 화면 큰 덩이)로 씁니다. `100vh`·`h-screen`·`--vh`·머리 높이를 숫자로 뺀 `calc(100dvh - Npx)`는 주소창이 접힐 때 어긋납니다. 머리 높이는 `var(--workspace-header-height)`로 뺍니다.");
    if (scanned.measures.size > 0) add(LAYOUT_SHELL_RULES.JS_VIEWPORT_MEASURE, displayPath, `화면·요소 크기를 JS로 재서(${[...scanned.measures].sort().join("·")}) 배치를 바꾸지 않습니다. 보이고 숨기기는 \`hidden md:block\`, 부모 폭 기준은 \`@container\`, 동작이 다른 부품을 고를 때만 \`useWideWorkspace\`처럼 matchMedia 구독을 씁니다.`);
    if (has(ZOOM_LOCK)) add(LAYOUT_SHELL_RULES.ZOOM_LOCK, displayPath, "확대를 막지 않습니다(WCAG 1.4.4). iOS 입력 확대는 입력 글자를 16px 이상(`Input` 17px)으로 두어 막습니다.");
    if (!OVERFLOW_X_HIDDEN_OWNERS.test(displayPath) && has(OVERFLOW_X_HIDDEN)) add(LAYOUT_SHELL_RULES.OVERFLOW_X_HIDDEN, displayPath, "가로 넘침은 `overflow-x-clip`으로 막습니다. `overflow-x-hidden`은 스크롤 상자를 만들어 안쪽 sticky(위 머리·조건 줄)를 깹니다. 먼저 `min-w-0`·`minmax(0,1fr)`로 넘침의 원인을 없앱니다.");
    if (has(OVERSCROLL_NONE)) add(LAYOUT_SHELL_RULES.OVERSCROLL_NONE, displayPath, "`overscroll-none`은 휴대폰의 당겨서 새로고침을 죽입니다. 따로 스크롤하는 안쪽 패널(시트·보조 패널)에만 `overscroll-contain`을 씁니다.");
    if (scanned.lineBreak) add(LAYOUT_SHELL_RULES.MANUAL_LINE_BREAK, displayPath, "`<br>`로 줄 위치를 손으로 정하지 않습니다. 한국어 줄바꿈은 전역 `word-break: keep-all`이 어절 단위로 하고, 제목은 `text-balance`가 균형을 잡습니다. 줄을 나눠야 하면 문단이나 목록으로 나눕니다.");
    if (FRAME_FILE.test(displayPath) && has(FRAME_HAND_WIDTH)) add(LAYOUT_SHELL_RULES.FRAME_HAND_WIDTH, displayPath, "화면 틀 파일(page·layout·*-frame)에서 폭을 손으로 정하지 않습니다(`max-w-*`·`mx-auto`·`w-[Npx]`). 폭은 `PageFrame`의 `width`(narrow·wide·fill)가 고르고 가운데 정렬은 workspace-layout.css가 합니다. 긴 글 한 단만 `max-w-prose`로 묶습니다.");
    if (!INLINE_HTML_OWNERS.has(displayPath) && scanned.innerHtml) add(LAYOUT_SHELL_RULES.INLINE_HTML, displayPath, "HTML 문자열을 직접 넣지 않습니다(`dangerouslySetInnerHTML`). 첫 paint 전 명암 script 하나만 루트 layout에 있습니다. 글은 JSX로 그립니다.");
  }
  return findings.sort((left, right) => codePointCompare(`${left.rule}\0${left.path}`, `${right.rule}\0${right.path}`));
}
