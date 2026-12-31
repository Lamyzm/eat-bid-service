/** @module 책임: 확장(apps/extension)의 칸 넷 사이 import 방향과 WXT 진입점이 부르는 칸을 검사해 ADR 0078 결정 3을 CLI 실패로 지킨다. */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const repoRoot = process.env.EXTENSION_BOUNDARIES_ROOT
  ? path.resolve(process.env.EXTENSION_BOUNDARIES_ROOT)
  : fileURLToPath(new URL("../../", import.meta.url));

/**
 * 칸마다 import할 수 있는 다른 칸이다. 의존 방향은 화면·어댑터·백그라운드 → 판단이다(ADR 0078 결정 3, ADR 0143 결정 6).
 * `judge`는 순수 규칙이라 누구도 부르지 않는다. `background`는 우리 Server 통신과 사이트의 공고 열기를 맡고, eaT 탭과 주고받는 주문의
 * 모양과 탭 고르기 규칙만 `judge`에서 읽는다.
 * eaT를 아는 칸은 `eat-adapter` 하나뿐이어야 eaT 화면이 바뀔 때 고칠 곳이 하나로 남는다.
 */
export const CELL_IMPORTS = Object.freeze({
  "eat-adapter": Object.freeze(["judge"]),
  judge: Object.freeze([]),
  panel: Object.freeze(["judge"]),
  background: Object.freeze(["judge"]),
});

/** 크롬·WXT 런타임을 아는 패키지다. 순수 규칙 칸이 이것을 부르면 시험에서 브라우저 없이 돌릴 수 없게 된다. */
const RUNTIME_PACKAGE = /^(?:wxt(?:\/|$)|#imports$|@wxt-dev\/)/u;

/**
 * WXT 진입점은 자기 칸 하나만 부른다. 진입점 이름은 WXT 규약(파일 또는 폴더 이름)을 따른다. 목록에 없는 진입점은
 * 어느 칸 소속인지 정하지 않은 것이라 실패로 본다.
 */
function entrypointCell(relativePath) {
  const name = relativePath.split("/")[0].replace(/\.[cm]?tsx?$/u, "");
  if (name === "background") return "background";
  if (name === "sidepanel" || name.endsWith(".sidepanel")) return "panel";
  if (name === "content" || name.endsWith(".content")) return "eat-adapter";
  // 연습 화면은 가짜 eaT라 어느 칸도 부르지 않는다. 자기만의 이름을 주면 다른 칸 import가 곧 경계 위반이 된다.
  if (name === "practice") return "practice";
  return undefined;
}

const SOURCE = /\.[cm]?tsx?$/u;
const compare = (left, right) => (left < right ? -1 : left > right ? 1 : 0);

function sourceFiles(directory) {
  let entries;
  try {
    entries = readdirSync(directory, { recursive: true });
  } catch {
    return [];
  }
  return entries
    .map((entry) => entry.toString().replaceAll("\\", "/"))
    .filter((entry) => SOURCE.test(entry) && statSync(path.join(directory, entry)).isFile())
    .sort(compare);
}

function moduleSpecifiers(sourceFile) {
  const found = [];
  const visit = (node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) {
      found.push({ text: node.moduleSpecifier.text, node: node.moduleSpecifier });
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) {
      found.push({ text: node.arguments[0].text, node: node.arguments[0] });
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return found;
}

/** `src` 기준 상대 경로의 첫 폴더가 그 파일의 칸이다. 상대 import는 같은 기준으로 풀어 대상 칸을 찾는다. */
function targetCell(fromFile, specifier) {
  if (!specifier.startsWith(".")) return undefined;
  const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), specifier));
  if (resolved.startsWith("..")) return { outside: true };
  return { cell: resolved.split("/")[0] };
}

export function inspectExtensionBoundaries({ repoRoot: root, sourceRoot = "apps/extension/src" }) {
  const directory = path.join(path.resolve(root), sourceRoot);
  const files = sourceFiles(directory);
  const findings = [];
  const report = (file, sourceFile, node, rule, reason) => {
    const line = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
    findings.push({ path: `${sourceRoot}/${file}`, line, rule, reason });
  };

  for (const file of files) {
    const source = readFileSync(path.join(directory, file), "utf8");
    const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
    const [top] = file.split("/");
    const isEntrypoint = top === "entrypoints";
    const ownCell = isEntrypoint ? entrypointCell(file.slice("entrypoints/".length)) : top;

    if (!isEntrypoint && !(ownCell in CELL_IMPORTS)) {
      report(file, sourceFile, sourceFile, "unknown-cell", `src/${ownCell}는 칸 넷(${Object.keys(CELL_IMPORTS).join("·")})이나 entrypoints가 아니다. 새 칸은 ADR 0078을 먼저 고친다.`);
      continue;
    }
    if (isEntrypoint && ownCell === undefined) {
      report(file, sourceFile, sourceFile, "unknown-entrypoint", "어느 칸을 부르는 진입점인지 정해지지 않았다. background·sidepanel·content·practice 진입점만 둔다.");
      continue;
    }

    for (const { text, node } of moduleSpecifiers(sourceFile)) {
      if (ownCell === "judge" && RUNTIME_PACKAGE.test(text)) {
        report(file, sourceFile, node, "judge-imports-runtime", `judge가 브라우저 런타임 ${text}을(를) 부른다. 순수 규칙은 크롬·WXT를 모른다.`);
        continue;
      }
      const target = targetCell(file, text);
      if (target === undefined) continue;
      if (target.outside) {
        report(file, sourceFile, node, "outside-source", `${text}는 apps/extension/src 밖을 상대 경로로 부른다. 공용 코드는 @eatbid 패키지로 부른다.`);
        continue;
      }
      if (target.cell === "entrypoints") {
        report(file, sourceFile, node, "imports-entrypoint", "진입점은 칸을 부를 뿐 다른 코드가 부르는 대상이 아니다.");
        continue;
      }
      if (target.cell === ownCell) continue;
      if (isEntrypoint) {
        report(file, sourceFile, node, "entrypoint-crosses-cell", `이 진입점은 ${ownCell} 칸만 부른다. ${target.cell}을(를) 부르려면 ${ownCell} 칸을 거친다.`);
        continue;
      }
      if (!CELL_IMPORTS[ownCell].includes(target.cell)) {
        report(file, sourceFile, node, "cell-direction", `${ownCell}은(는) ${target.cell}을(를) 부를 수 없다. 의존 방향은 화면·어댑터·백그라운드 → 판단이다(ADR 0078 결정 3, ADR 0143 결정 6).`);
      }
    }
  }
  return { inspectedCount: files.length, findings };
}

function main() {
  const report = inspectExtensionBoundaries({ repoRoot });
  if (report.findings.length) {
    console.error("확장 칸 경계 검사가 실패했습니다:");
    for (const item of report.findings) console.error(`- ${item.path}:${item.line} [${item.rule}] ${item.reason}`);
    process.exitCode = 1;
    return;
  }
  console.log(`확장 칸 경계 검사가 통과했습니다. 소스 ${report.inspectedCount}개`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
