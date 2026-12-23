/**
 * @module 책임: query builder 토큰(`DATABASE`)을 Nest 조립 파일만 import하는지 판정한다(ADR 0131 결정 2). 기능 모듈이 자기 adapter를
 * 만들려고 토큰이 전역에 나와 있으므로, controller나 use case가 port를 거치지 않고 SQL에 닿는 길을 여기서 막는다.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

const SOURCE_ROOT = "apps/server/src";
const HANDLE_TOKEN = "DATABASE";
const TOKEN_MODULE = /(?:^|\/)database\.tokens(?:\.[cm]?[jt]s)?$/u;
const ASSEMBLY_FILE = /\.module\.ts$/u;
const TEST_FILE = /\.(?:test|spec)\.[cm]?ts$/u;

/** import든 재수출이든 토큰 이름을 가져오는 자리를 돌려준다. 통째로 가져오는 꼴(`* as`, `export *`)은 이름을 숨기므로 같은 것으로 본다. */
function takesHandle(statement) {
  if (!ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement)) return false;
  const specifier = statement.moduleSpecifier;
  if (specifier === undefined || !ts.isStringLiteralLike(specifier) || !TOKEN_MODULE.test(specifier.text)) return false;
  const bindings = ts.isImportDeclaration(statement) ? statement.importClause?.namedBindings : statement.exportClause;
  if (bindings === undefined) return ts.isExportDeclaration(statement);
  if (!ts.isNamedImports(bindings) && !ts.isNamedExports(bindings)) return true;
  return bindings.elements.some((element) => (element.propertyName ?? element.name).text === HANDLE_TOKEN);
}

export function inspectDatabaseHandles({ repoRoot }) {
  const directory = path.join(path.resolve(repoRoot), SOURCE_ROOT);
  const files = readdirSync(directory, { recursive: true })
    .map((entry) => entry.toString().replaceAll("\\", "/"))
    .filter((entry) => entry.endsWith(".ts") && !ASSEMBLY_FILE.test(entry) && !TEST_FILE.test(entry))
    .sort();
  const findings = [];
  for (const file of files) {
    const source = readFileSync(path.join(directory, file), "utf8");
    if (!source.includes("database.tokens")) continue;
    const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    for (const statement of sourceFile.statements.filter(takesHandle)) {
      findings.push({
        path: `${SOURCE_ROOT}/${file}`,
        line: sourceFile.getLineAndCharacterOfPosition(statement.getStart(sourceFile)).line + 1,
        rule: "database-handle-outside-module",
        reason: `${HANDLE_TOKEN} 토큰은 기능의 *.module.ts만 import한다. SQL은 infrastructure adapter에 두고, adapter는 module이 만들어 use case에 넣는다(ADR 0131 결정 2).`,
      });
    }
  }
  return { inspectedCount: files.length, findings };
}
