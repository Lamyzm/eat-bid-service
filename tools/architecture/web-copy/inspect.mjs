/** @module 책임: web 화면 소스의 문자열·template·JSX 글을 훑어 금지 말과 질문형 문구 finding을 파일 단위 열쇠와 함께 만든다. 사용자가 묻는 자리(`<summary>`·`<dt>`) 안의 물음은 질문형으로 보지 않는다. */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { isTestOrFixture, isTypeScriptSource, normalizedPath } from "../decision-vocabulary/policy.mjs";
import { COPY_RULES, countUnit, forbiddenWord, internalWord, isQuestion, screenForbiddenWord } from "./policy.mjs";

const IGNORED_DIRECTORIES = new Set(["node_modules", ".next", "dist", "coverage", "generated"]);

function sourceFiles(root) {
  const files = [];
  const visit = (entry) => {
    if (!existsSync(entry)) return;
    if (statSync(entry).isDirectory()) {
      if (!IGNORED_DIRECTORIES.has(path.basename(entry))) for (const child of readdirSync(entry)) visit(path.join(entry, child));
    } else if (isTypeScriptSource(entry) && !isTestOrFixture(entry)) files.push(entry);
  };
  visit(root);
  return files.sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
}

/**
 * 사용자가 묻는 말의 자리다. 자주 묻는 질문의 펼침 머리(`<summary>`)와 정의 목록의 머리(`<dt>`)는 화면이 사장님께 묻는 글이 아니라
 * 사장님이 품는 질문을 그대로 적고 펼치면(또는 바로 옆 `<dd>`에) 답이 서는 꼴이다. 질문형 규칙이 막으려는 것은 화면이 할 일·사실 대신
 * 되묻는 글(#479)이므로 이 두 구조 안의 글은 질문형 판정에서 뺀다. 이름이 아니라 구조로 가르므로 파일·문장 예외 목록이 필요 없다(ADR 0042).
 */
const USER_QUESTION_TAGS = new Set(["summary", "dt"]);

function jsxTagName(node, sourceFile) {
  if (ts.isJsxElement(node)) return node.openingElement.tagName.getText(sourceFile);
  return undefined;
}

function previousIsExpression(node) {
  const siblings = node.parent && "children" in node.parent ? node.parent.children : undefined;
  if (!siblings) return false;
  const index = siblings.indexOf(node);
  return index > 0 && ts.isJsxExpression(siblings[index - 1]);
}

/** 사용자가 읽을 수 있는 글자만 모은다. 주석·식별자·import 경로는 화면에 나오지 않는다. */
function visibleTexts(sourceFile) {
  const texts = [];
  const visit = (node, inUserQuestion) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node))) return;
    const tag = jsxTagName(node, sourceFile);
    const nested = inUserQuestion || (tag !== undefined && USER_QUESTION_TAGS.has(tag));
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node) || ts.isJsxText(node)) {
      // template 가운데·꼬리와 식 뒤의 JSX 글은 값 바로 뒤에 붙는 조각이다. 건수 단위(`${n}줄`)는 이 자리에서만 낱말과 갈린다.
      const afterValue = ts.isTemplateMiddle(node) || ts.isTemplateTail(node) || (ts.isJsxText(node) && previousIsExpression(node));
      if (node.text.trim()) texts.push({ text: node.text, position: node.getStart(sourceFile), userQuestion: nested, kind: afterValue ? "after-value" : "text" });
    }
    ts.forEachChild(node, (child) => visit(child, nested));
  };
  visit(sourceFile, false);
  return texts;
}

/** 파일마다 규칙별 첫 위반 한 줄만 보고한다. 열쇠는 파일 경로라 같은 파일의 위반이 늘어도 목록은 그대로다. */
export function inspectWebCopy({ repoRoot, sourceRoot }) {
  const findings = [];
  let fileCount = 0;
  for (const filePath of sourceFiles(path.join(repoRoot, sourceRoot))) {
    fileCount += 1;
    const source = readFileSync(filePath, "utf8");
    const sourceFile = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, true, filePath.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const displayPath = normalizedPath(repoRoot, filePath);
    const seen = new Set();
    for (const { text, position, userQuestion, kind } of visibleTexts(sourceFile)) {
      const line = sourceFile.getLineAndCharacterOfPosition(position).line + 1;
      const word = forbiddenWord(text);
      if (word !== undefined && !seen.has(COPY_RULES.FORBIDDEN_WORD)) {
        seen.add(COPY_RULES.FORBIDDEN_WORD);
        findings.push({ rule: COPY_RULES.FORBIDDEN_WORD, path: displayPath, key: displayPath, line, phrase: word, reason: "우리 연구·코드 말은 사용자 화면에 쓰지 않습니다. 대신 쓸 말은 docs/product/ui-words.md \"쓰지 않는 말\" 표에 있습니다." });
      }
      const internal = internalWord(text);
      if (internal !== undefined && !seen.has(COPY_RULES.INTERNAL_WORD)) {
        seen.add(COPY_RULES.INTERNAL_WORD);
        findings.push({ rule: COPY_RULES.INTERNAL_WORD, path: displayPath, key: displayPath, line, phrase: internal, reason: "우리끼리 부르는 말은 화면에 쓰지 않습니다. 무엇이 왜 빠졌는지 사실로 말합니다(docs/product/ui-words.md \"쓰지 않는 말\")." });
      }
      const unit = countUnit(text, kind);
      if (unit !== undefined && !seen.has(COPY_RULES.COUNT_UNIT)) {
        seen.add(COPY_RULES.COUNT_UNIT);
        findings.push({ rule: COPY_RULES.COUNT_UNIT, path: displayPath, key: displayPath, line, phrase: unit, reason: "건수는 `건`·`곳`으로 셉니다. 표의 `줄`은 우리 말입니다(docs/product/ui-words.md \"쓰지 않는 말\")." });
      }
      const screenWord = screenForbiddenWord(displayPath, text);
      if (screenWord !== undefined && !seen.has(COPY_RULES.SCREEN_WORD)) {
        seen.add(COPY_RULES.SCREEN_WORD);
        findings.push({ rule: COPY_RULES.SCREEN_WORD, path: displayPath, key: displayPath, line, phrase: screenWord.word, reason: screenWord.reason });
      }
      if (!userQuestion && isQuestion(text) && !seen.has(COPY_RULES.QUESTION)) {
        seen.add(COPY_RULES.QUESTION);
        findings.push({ rule: COPY_RULES.QUESTION, path: displayPath, key: displayPath, line, phrase: text.trim().slice(0, 40), reason: "화면 글은 묻지 않고 할 일과 사실을 말합니다(질문형 문구 금지)." });
      }
    }
  }
  return { findings, fileCount };
}
