/**
 * @module 책임: 서버가 Nest HTTP 예외에 실은 오류 code가 전역 Problem Details 필터를 지나 그대로 응답에 닿는지 판정해,
 * 필터가 상태별 고정 code로 조용히 덮어쓰는 자리를 CLI 실패로 드러낸다(#571, 가이드 B10).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

/** 필터 파일이다. 상태→code 표와 404 세분 목록을 여기서 읽어 검사기가 표를 따로 베끼지 않는다. */
export const PROBLEM_FILTER_PATH = "apps/server/src/platform/http/problem-details.filter.ts";

/**
 * `@nestjs/common` 내장 예외의 HTTP 상태다. 이 표는 우리 규칙이 아니라 Nest가 정한 사실이라 베껴도 갈리지 않는다.
 * 표에 없는 예외 class는 판정하지 않고 지나간다(우리 예외는 HTTP 예외가 아니라 typed failure다).
 */
const NEST_EXCEPTION_STATUS = new Map([
  ["BadRequestException", 400],
  ["UnauthorizedException", 401],
  ["ForbiddenException", 403],
  ["NotFoundException", 404],
  ["MethodNotAllowedException", 405],
  ["NotAcceptableException", 406],
  ["RequestTimeoutException", 408],
  ["ConflictException", 409],
  ["GoneException", 410],
  ["PreconditionFailedException", 412],
  ["PayloadTooLargeException", 413],
  ["UnsupportedMediaTypeException", 415],
  ["ImATeapotException", 418],
  ["MisdirectedException", 421],
  ["UnprocessableEntityException", 422],
  ["InternalServerErrorException", 500],
  ["NotImplementedException", 501],
  ["BadGatewayException", 502],
  ["ServiceUnavailableException", 503],
  ["GatewayTimeoutException", 504],
  ["HttpVersionNotSupportedException", 505],
]);

/** `new HttpException(body, HttpStatus.X)`의 상태 이름이다. Nest `HttpStatus` enum 값을 그대로 옮겼다. */
const HTTP_STATUS_NAMES = new Map([
  ["BAD_REQUEST", 400], ["UNAUTHORIZED", 401], ["FORBIDDEN", 403], ["NOT_FOUND", 404], ["METHOD_NOT_ALLOWED", 405],
  ["NOT_ACCEPTABLE", 406], ["REQUEST_TIMEOUT", 408], ["CONFLICT", 409], ["GONE", 410], ["PRECONDITION_FAILED", 412],
  ["PAYLOAD_TOO_LARGE", 413], ["UNSUPPORTED_MEDIA_TYPE", 415], ["UNPROCESSABLE_ENTITY", 422], ["TOO_MANY_REQUESTS", 429],
  ["INTERNAL_SERVER_ERROR", 500], ["NOT_IMPLEMENTED", 501], ["BAD_GATEWAY", 502], ["SERVICE_UNAVAILABLE", 503],
  ["GATEWAY_TIMEOUT", 504],
]);

const TEST_FILE = /\.(?:test|spec)\.[cm]?tsx?$/u;
const SOURCE_FILE = /\.[cm]?ts$/u;
const compare = (left, right) => (left < right ? -1 : left > right ? 1 : 0);

function parse(file, source) {
  return ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
}

function propertyName(node) {
  if (ts.isIdentifier(node) || ts.isStringLiteralLike(node) || ts.isNumericLiteral(node)) return node.text;
  return null;
}

function stringProperty(objectLiteral, name) {
  for (const property of objectLiteral.properties) {
    // `{ code }` 줄임 꼴은 변수라 값을 알 수 없다. 이름 노드를 돌려 호출자가 판정 불가로 다루게 한다.
    if (ts.isShorthandPropertyAssignment(property) && property.name.text === name) return property.name;
    // 펼침(`...base`)에 code가 숨어 있으면 판정할 수 없으므로 같은 이유로 그 노드를 돌려준다.
    if (ts.isSpreadAssignment(property)) return property.expression;
    if (!ts.isPropertyAssignment(property) || propertyName(property.name) !== name) continue;
    return property.initializer;
  }
  return undefined;
}

function objectLiteralOf(sourceFile, variableName) {
  let found = null;
  const visit = (node) => {
    if (found) return;
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === variableName) {
      let initializer = node.initializer;
      while (initializer && (ts.isAsExpression(initializer) || ts.isSatisfiesExpression?.(initializer))) {
        initializer = initializer.expression;
      }
      if (initializer && ts.isObjectLiteralExpression(initializer)) found = initializer;
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return found;
}

/**
 * 필터의 `definitions`(상태→code)와 `specificNotFound`(404에서만 그대로 두는 code) 두 표를 읽는다. 표 꼴이 바뀌어
 * 읽지 못하면 조용히 빈 표로 두지 않고 던진다 — 빈 표면 모든 code가 위반으로 보이거나, 반대로 검사가 꺼진다.
 */
export function readProblemTables(source) {
  const sourceFile = parse(PROBLEM_FILTER_PATH, source);
  const definitions = objectLiteralOf(sourceFile, "definitions");
  const specificNotFound = objectLiteralOf(sourceFile, "specificNotFound");
  if (!definitions || !specificNotFound) {
    throw new Error(`${PROBLEM_FILTER_PATH}에서 definitions·specificNotFound 표를 찾지 못했다. 검사기를 필터와 함께 고친다.`);
  }
  const codeByStatus = new Map();
  for (const property of definitions.properties) {
    if (!ts.isPropertyAssignment(property) || !ts.isObjectLiteralExpression(property.initializer)) continue;
    const status = Number(propertyName(property.name));
    const code = stringProperty(property.initializer, "code");
    if (Number.isInteger(status) && code && ts.isStringLiteralLike(code)) codeByStatus.set(status, code.text);
  }
  const notFoundCodes = new Set();
  for (const property of specificNotFound.properties) {
    const name = ts.isPropertyAssignment(property) ? propertyName(property.name) : null;
    if (name) notFoundCodes.add(name);
  }
  if (!codeByStatus.has(500)) throw new Error(`${PROBLEM_FILTER_PATH}의 definitions에 500이 없다.`);
  return { codeByStatus, notFoundCodes };
}

/** 필터의 `problemForStatus`·`definitionForException`과 같은 규칙으로, 그 상태·code 조합이 실제로 내보낼 code를 돌려준다. */
export function emittedProblemCode(tables, status, code) {
  if (status === 404 && code !== null && tables.notFoundCodes.has(code)) return code;
  return tables.codeByStatus.get(status) ?? tables.codeByStatus.get(500);
}

/** `@nestjs/common`에서 가져온 이름(지역 이름→원래 이름)과 namespace import 이름을 모은다. */
function nestImports(sourceFile) {
  const names = new Map();
  const namespaces = new Set();
  for (const statement of sourceFile.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteralLike(statement.moduleSpecifier)) continue;
    if (statement.moduleSpecifier.text !== "@nestjs/common") continue;
    const bindings = statement.importClause?.namedBindings;
    if (!bindings) continue;
    if (ts.isNamespaceImport(bindings)) {
      namespaces.add(bindings.name.text);
      continue;
    }
    for (const element of bindings.elements) {
      names.set(element.name.text, element.propertyName?.text ?? element.name.text);
    }
  }
  return { names, namespaces };
}

/** 식이 가리키는 `@nestjs/common`의 원래 이름이다. `ConflictException`과 `common.ConflictException` 둘 다 읽는다. */
function nestName(expression, imported) {
  if (ts.isIdentifier(expression)) return imported.names.get(expression.text) ?? null;
  if (ts.isPropertyAccessExpression(expression) && ts.isIdentifier(expression.expression)
    && imported.namespaces.has(expression.expression.text)) return expression.name.text;
  return null;
}

function statusArgumentOf(argument, imported) {
  if (!argument) return "dynamic";
  if (ts.isNumericLiteral(argument)) return Number(argument.text);
  if (ts.isPropertyAccessExpression(argument) && nestName(argument.expression, imported) === "HttpStatus") {
    return HTTP_STATUS_NAMES.get(argument.name.text) ?? "dynamic";
  }
  return "dynamic";
}

/** Nest 예외 class 이름과 생성 인자로 상태를 정한다. Nest 예외가 아니면 `null`이다. */
function statusFor(original, args, imported) {
  if (!original) return null;
  if (original === "HttpException") return statusArgumentOf(args?.[1], imported);
  return NEST_EXCEPTION_STATUS.get(original) ?? null;
}

function lineOf(sourceFile, node) {
  return sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
}

const UNDECIDABLE_REASON = "HTTP 예외의 code나 상태를 literal로 적지 않아 필터가 그대로 내보낼지 판정할 수 없다. "
  + "상태는 Nest 예외 class(또는 HttpStatus 이름)로, 본문은 객체 literal로, code는 문자열 literal로 적는다.";

/**
 * 한 파일에서 Nest 예외를 만드는 두 꼴을 본다: `new <Nest 예외>(본문)`과, Nest 예외를 상속한 class 안의 `super(본문)`.
 * 본문이 없거나 문자열(message)이면 code가 없어 볼 것이 없고, 객체 literal이 아닌 식(변수·호출)은 code를 알 수 없어
 * 판정 불가로 막는다 — 조용히 지나가면 검사가 우회된다.
 */
export function problemCodeFindings(repositoryPath, source, tables) {
  const sourceFile = parse(repositoryPath, source);
  const imported = nestImports(sourceFile);
  if (imported.names.size === 0 && imported.namespaces.size === 0) return [];
  const findings = [];
  const judge = (node, status, body) => {
    // `undefined`를 첫 인자로 넘기는 꼴(`new X(undefined, { cause })`)도 본문이 없는 것이다.
    if (status === null || body === undefined || ts.isStringLiteralLike(body)
      || (ts.isIdentifier(body) && body.text === "undefined")) return;
    const line = lineOf(sourceFile, node);
    if (!ts.isObjectLiteralExpression(body)) {
      findings.push({ path: repositoryPath, line, rule: "problem-code-undecidable", reason: UNDECIDABLE_REASON });
      return;
    }
    const code = stringProperty(body, "code");
    if (code === undefined) return;
    if (status === "dynamic" || !ts.isStringLiteralLike(code)) {
      findings.push({ path: repositoryPath, line, rule: "problem-code-undecidable", reason: UNDECIDABLE_REASON });
      return;
    }
    const emitted = emittedProblemCode(tables, status, code.text);
    if (emitted !== code.text) {
      findings.push({
        path: repositoryPath,
        line,
        rule: "problem-code-dropped",
        reason: `${status} 예외에 실은 code "${code.text}"는 전역 필터가 "${emitted}"로 바꿔 응답에 닿지 않는다. `
          + `내보내는 code("${emitted}")를 그대로 적거나, 화면이 이유를 가려야 하면 200 결과 union으로 낸다(#571, 함정 메모 EAT-372).`,
      });
    }
  };
  const visit = (node, superName) => {
    if (ts.isClassLike(node)) {
      const extendsClause = node.heritageClauses?.find((clause) => clause.token === ts.SyntaxKind.ExtendsKeyword);
      const parent = extendsClause?.types[0]?.expression;
      const inherited = parent ? nestName(parent, imported) : null;
      ts.forEachChild(node, (child) => visit(child, inherited));
      return;
    }
    if (ts.isNewExpression(node)) {
      const original = nestName(node.expression, imported);
      judge(node, statusFor(original, node.arguments, imported), node.arguments?.[0]);
    }
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.SuperKeyword && superName) {
      judge(node, statusFor(superName, node.arguments, imported), node.arguments[0]);
    }
    ts.forEachChild(node, (child) => visit(child, superName));
  };
  visit(sourceFile, null);
  return findings;
}

function productionSources(directory) {
  let entries;
  try {
    entries = readdirSync(directory, { recursive: true });
  } catch {
    return [];
  }
  return entries
    .map((entry) => entry.toString().replaceAll("\\", "/"))
    .filter((entry) => SOURCE_FILE.test(entry) && !TEST_FILE.test(entry) && !entry.includes("__fixtures__/"))
    .filter((entry) => statSync(path.join(directory, entry)).isFile())
    .sort(compare);
}

/** `apps/server/src` 전체의 production 파일을 본다. 필터 파일을 읽지 못하면 검사 실패로 끝낸다. */
export function inspectProblemCodes({ repoRoot, sourceRoot = "apps/server/src" }) {
  const root = path.resolve(repoRoot);
  const tables = readProblemTables(readFileSync(path.join(root, PROBLEM_FILTER_PATH), "utf8"));
  const directory = path.join(root, sourceRoot);
  const files = productionSources(directory);
  const findings = [];
  for (const file of files) {
    const repositoryPath = `${sourceRoot}/${file}`;
    findings.push(...problemCodeFindings(repositoryPath, readFileSync(path.join(directory, file), "utf8"), tables));
  }
  return { inspectedCount: files.length, findings };
}
