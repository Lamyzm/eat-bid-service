/**
 * @module 책임: 탭 제목과 공유 카드의 주인이 메타데이터 함수 하나인지 본다 — 화면마다 제목을 내는지, 그 함수 밖에서 `openGraph`·
 * `twitter`를 짓거나 `document.title`에 쓰거나 JSX `<title>`을 그리는지(가이드 P17·R46 메타 줄, #569). 옛 위반 없이 0에서 시작한다.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { codePointCompare, isTestOrFixture, normalizedPath } from "./policy.mjs";

export const METADATA_OWNER_RULES = Object.freeze({
  PAGE_METADATA_MISSING: "page-metadata-missing",
  PAGE_METADATA_BYPASS: "page-metadata-bypass",
  METADATA_LITERAL: "metadata-literal",
  DOCUMENT_TITLE_WRITE: "document-title-write",
  JSX_TITLE: "jsx-title",
});

export const METADATA_OWNER = "apps/web/src/shell/site/metadata.ts";
// 루트 layout을 대신해 자기 `<html>`을 그리는 전역 오류 경계에는 메타데이터가 실리지 않아 `<title>`이 유일한 제목이다.
const JSX_TITLE_OWNERS = new Set(["apps/web/src/app/global-error.tsx"]);
// `twitter`는 아이콘 목록 같은 다른 뜻의 이름이기도 해서, 카드 꼴(`card` 키를 가진 객체)일 때만 공유 카드로 본다.
function isShareCard(name, initializer) {
  if (!ts.isObjectLiteralExpression(initializer)) return false;
  if (name === "openGraph") return true;
  return name === "twitter" && initializer.properties.some((property) => property.name && ts.isIdentifier(property.name) && property.name.text === "card");
}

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

const isExported = (node) => ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword);

/** `export const metadata`·`export const generateMetadata`·`export (async) function generateMetadata` 중 하나가 있나. */
function exportsMetadata(sourceFile) {
  return sourceFile.statements.some((statement) => {
    if (ts.isFunctionDeclaration(statement) && isExported(statement)) return statement.name?.text === "generateMetadata";
    if (ts.isVariableStatement(statement) && isExported(statement)) {
      return statement.declarationList.declarations.some((declaration) => ts.isIdentifier(declaration.name) && ["metadata", "generateMetadata"].includes(declaration.name.text));
    }
    if (ts.isExportDeclaration(statement) && statement.exportClause && ts.isNamedExports(statement.exportClause)) {
      return statement.exportClause.elements.some((element) => ["metadata", "generateMetadata"].includes(element.name.text));
    }
    return false;
  });
}

/** 화면이 `export const metadata`를 함수 호출이 아닌 값(리터럴·다른 함수)으로 내면 그 자리에서 공유 카드·제목 꼴이 갈린다. */
function metadataBypassesOwner(sourceFile) {
  for (const statement of sourceFile.statements) {
    if (!ts.isVariableStatement(statement) || !isExported(statement)) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (!ts.isIdentifier(declaration.name) || declaration.name.text !== "metadata" || !declaration.initializer) continue;
      const value = declaration.initializer;
      if (!ts.isCallExpression(value) || !ts.isIdentifier(value.expression) || value.expression.text !== "constructMetadata") return true;
    }
  }
  return false;
}

// SVG 안 `<title>`은 문서 제목이 아니라 그림의 접근 가능한 이름이다. 그림 조각을 따로 둔 부품(`<g>`만 돌려주는 것)도 있어
// 가장 가까운 부모 요소가 SVG 요소인지로 가른다.
const SVG_PARENTS = new Set(["svg", "g", "circle", "ellipse", "line", "path", "polygon", "polyline", "rect", "text", "tspan", "use", "symbol"]);
function insideSvg(node) {
  for (let current = node.parent; current; current = current.parent) {
    if (ts.isJsxElement(current)) return SVG_PARENTS.has(current.openingElement.tagName.getText());
  }
  return false;
}

function scan(sourceFile) {
  const found = { shareCard: false, titleWrite: false, jsxTitle: false };
  const visit = (node) => {
    if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.name) && isShareCard(node.name.text, node.initializer)) found.shareCard = true;
    // `{ openGraph }` 단축 속성은 값을 다른 자리에서 손으로 지었다는 뜻이다.
    if (ts.isShorthandPropertyAssignment(node) && node.name.text === "openGraph") found.shareCard = true;
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
      const target = node.left;
      if (ts.isPropertyAccessExpression(target) && target.name.text === "title" && /(?:^|\.)document$/.test(target.expression.getText())) found.titleWrite = true;
    }
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText() === "title" && !insideSvg(ts.isJsxOpeningElement(node) ? node.parent : node)) found.jsxTitle = true;
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return found;
}

export function metadataOwnerFindings(root, sourceRoot) {
  const findings = [];
  const add = (rule, displayPath, reason) => findings.push({ rule, path: displayPath, kind: "SourceFile", reason, key: displayPath });
  const appRoot = path.join(sourceRoot, "app");
  const files = walkFiles(sourceRoot, (entry) => /\.[cm]?tsx?$/i.test(entry) && !/\.d\.ts$/i.test(entry) && !isTestOrFixture(entry));
  for (const file of files) {
    const displayPath = normalizedPath(root, file);
    const kind = file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const sourceFile = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, kind);
    const isPage = path.basename(file) === "page.tsx" && path.resolve(file).startsWith(path.resolve(appRoot) + path.sep);
    if (isPage && !exportsMetadata(sourceFile)) add(METADATA_OWNER_RULES.PAGE_METADATA_MISSING, displayPath, "화면마다 탭 제목을 냅니다. `export const metadata = constructMetadata({ title: '화면 이름' })`(`@/shell/site/metadata`)을 두십시오. 제목이 없으면 탭 여럿이 모두 같은 이름이 됩니다.");
    if (isPage && metadataBypassesOwner(sourceFile)) add(METADATA_OWNER_RULES.PAGE_METADATA_BYPASS, displayPath, "화면 `metadata`는 `constructMetadata({ title })` 호출로만 냅니다. 리터럴로 내면 탭 제목 꼴과 공유 카드(그림 포함)가 그 화면에서만 갈립니다. 값이 데이터에 달리면 `generateMetadata` 안에서 같은 함수를 부릅니다.");
    const found = scan(sourceFile);
    if (displayPath !== METADATA_OWNER && found.shareCard) add(METADATA_OWNER_RULES.METADATA_LITERAL, displayPath, "공유 카드(`openGraph`·`twitter`)는 `constructMetadata()`(`@/shell/site/metadata`) 하나가 짓습니다. 화면에서 손으로 지으면 canonical과 카드 주소의 호스트가 갈립니다.");
    if (found.titleWrite) add(METADATA_OWNER_RULES.DOCUMENT_TITLE_WRITE, displayPath, "`document.title`에 쓰지 않습니다. 탭 제목은 `constructMetadata({ title })`가 서버에서 정합니다. 실시간 값을 탭에 올릴 화면이 생기면 가이드 P17의 `useLiveTitle` 하나를 들입니다.");
    if (!JSX_TITLE_OWNERS.has(displayPath) && found.jsxTitle) add(METADATA_OWNER_RULES.JSX_TITLE, displayPath, "JSX `<title>`을 그리지 않습니다. 메타데이터 제목과 둘 다 head에 들어가 들어온 길마다 다른 제목이 이깁니다. 제목은 `constructMetadata({ title })`로 냅니다(SVG 안 `<title>`은 괜찮습니다).");
  }
  return findings.sort((left, right) => codePointCompare(`${left.rule}\0${left.path}`, `${right.rule}\0${right.path}`));
}
