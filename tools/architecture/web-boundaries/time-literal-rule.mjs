/** @module 책임: 시간 숫자를 정책 파일 밖에 적지 못하게 하는 `time-literal` 판정을 소유한다(#570). */
import ts from "typescript";
import { calleeName, propertyName } from "./ast-names.mjs";

/**
 * 시간 값의 주인. 신선도·재시도 대기·요청 예산·캐시 유예는 이 파일에서만 숫자로 적는다.
 *
 * `time-literal`은 증명이 아니라 흔한 꼴을 막는 문법 검사다. 막는 것은 시간 자리(아래 열쇠·JSX 속성·변수·기본값·필드·대입, 단위·
 * 타이머 호출의 인자)에 놓인 숫자와, 같은 파일의 `const` 이름·`const` 객체 속성을 거친 숫자다. 함수 몸 안의 계산(`retryDelay:
 * (n) => …`), 다른 파일에서 가져온 값, 이름 가림(shadowing), 대괄호·중첩 속성(`T['s']`·`T.q.s`), `Math.min(…)` 같은 호출 인자,
 * 일부러 뺀 낱말(`duration`·`stale`·`interval`)은 보지 않는다 — 리뷰가 본다. 범위는 `apps/web/src`이고 CSS 움직임 토큰·
 * `packages/state-words`·확장은 밖이다.
 */
export const TIME_POLICY_OWNER = "apps/web/src/shared/lib/time-policy.ts";

/**
 * 값이 시간인 열쇠·JSX 속성·변수 이름(Next segment의 `export const revalidate`). 이 이름에 숫자를 적으면 같은 뜻의 시간이 자리마다
 * 달라진다(가이드 0-(e)). 시간 아닌 뜻으로도 흔한 낱말(`interval`은 차트 눈금 건너뛰기, `duration`은 이용권 개월 수, `stale`)은
 * 넣지 않는다.
 */
const TIME_KEYS = new Set([
  "staleTime",
  "gcTime",
  "refetchInterval",
  "retryDelay",
  "timeout",
  "totalTimeout",
  "delay",
  "delayDuration",
  "maxDuration",
  "revalidate",
  "expire",
  "maxAge",
  "ttl",
]);

/**
 * 숫자를 시간으로 바꾸는 단위 함수와 시간을 받는 호출(`AbortSignal.timeout`·타이머·debounce). 어느 인자든 숫자면 시간 값을 새로
 * 짓는 것이다.
 */
const TIME_CALLS = new Set([
  "milliseconds",
  "seconds",
  "minutes",
  "hours",
  "elapsedSeconds",
  "elapsedMinutes",
  "timeout",
  "setTimeout",
  "setInterval",
  "debounce",
  "throttle",
  "useDebounce",
  "useDebouncedValue",
  "useDebouncedCallback",
  "useThrottle",
]);

/** 판정에 뜻이 없는 껍질(괄호·`as`·`satisfies`·`!`)을 벗긴다. */
function unwrap(node) {
  let current = node;
  while (
    current !== undefined &&
    (ts.isParenthesizedExpression(current) ||
      ts.isAsExpression(current) ||
      ts.isSatisfiesExpression(current) ||
      ts.isNonNullExpression(current) ||
      ts.isTypeAssertionExpression(current))
  ) {
    current = current.expression;
  }
  return current;
}

/**
 * 같은 파일 안 `const 이름 = 값`의 초기값을 찾는다. import한 이름은 따라가지 않는다 — 파일을 넘어 따라가려면 typechecker가
 * 필요하고, 정책 파일이 아닌 곳에 시간 표를 하나 더 만드는 꼴은 리뷰가 본다.
 */
function localConstInitializer(identifier, sourceFile) {
  let found;
  const visit = (node) => {
    if (found !== undefined) return;
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === identifier.text &&
      node.initializer !== undefined &&
      ts.isVariableDeclarationList(node.parent) &&
      (node.parent.flags & ts.NodeFlags.Const) !== 0
    ) {
      found = node.initializer;
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return found;
}

/** 객체 literal(`Object.freeze`로 감싼 것 포함)에서 열쇠 하나의 값 식을 찾는다. 축약 속성은 그 이름 식을 돌려준다. */
function tableEntry(table, key) {
  let literal = unwrap(table);
  if (literal !== undefined && ts.isCallExpression(literal) && calleeName(literal) === "freeze") literal = unwrap(literal.arguments[0]);
  if (literal === undefined || !ts.isObjectLiteralExpression(literal)) return undefined;
  for (const item of literal.properties) {
    if (ts.isPropertyAssignment(item) && propertyName(item) === key) return item.initializer;
    if (ts.isShorthandPropertyAssignment(item) && item.name.text === key) return item.name;
  }
  return undefined;
}

const ARITHMETIC = new Map([
  [ts.SyntaxKind.PlusToken, (a, b) => a + b],
  [ts.SyntaxKind.MinusToken, (a, b) => a - b],
  [ts.SyntaxKind.AsteriskToken, (a, b) => a * b],
  [ts.SyntaxKind.SlashToken, (a, b) => a / b],
  [ts.SyntaxKind.PercentToken, (a, b) => a % b],
  [ts.SyntaxKind.AsteriskAsteriskToken, (a, b) => a ** b],
]);

/**
 * 식이 파일 안에서 숫자 하나로 정해지면 그 값을 돌려준다. 숫자 literal·`Infinity`·`Number.POSITIVE_INFINITY`, 같은 파일 const 이름,
 * const 객체 속성(`T.s`), 그것들의 단항·사칙 계산을 따라간다. 매개변수·`let`·호출이 섞이면 정해지지 않는다(`undefined`).
 */
function constantNumber(node, sourceFile, seen) {
  const value = unwrap(node);
  if (value === undefined) return undefined;
  if (ts.isNumericLiteral(value)) return Number(value.text.replaceAll("_", ""));
  if (ts.isIdentifier(value)) {
    if (value.text === "Infinity") return Number.POSITIVE_INFINITY;
    if (seen.has(value.text)) return undefined;
    seen.add(value.text);
    return constantNumber(localConstInitializer(value, sourceFile), sourceFile, seen);
  }
  if (ts.isPropertyAccessExpression(value) && ts.isIdentifier(value.expression)) {
    if (value.expression.text === "Number" && value.name.text === "POSITIVE_INFINITY") return Number.POSITIVE_INFINITY;
    const key = `${value.expression.text}.${value.name.text}`;
    if (seen.has(key)) return undefined;
    seen.add(key);
    const table = localConstInitializer(value.expression, sourceFile);
    return table === undefined ? undefined : constantNumber(tableEntry(table, value.name.text), sourceFile, seen);
  }
  if (ts.isPrefixUnaryExpression(value)) {
    const operand = constantNumber(value.operand, sourceFile, seen);
    if (operand === undefined) return undefined;
    if (value.operator === ts.SyntaxKind.MinusToken) return -operand;
    if (value.operator === ts.SyntaxKind.PlusToken) return operand;
    return undefined;
  }
  if (ts.isBinaryExpression(value)) {
    const apply = ARITHMETIC.get(value.operatorToken.kind);
    if (apply === undefined) return undefined;
    // 양쪽은 따로 따라간다. 한쪽이 본 이름을 다른 쪽에서 순환으로 오해하지 않게(`MINUTE * MINUTE`) 본 목록을 나눠 준다.
    const left = constantNumber(value.left, sourceFile, new Set(seen));
    const right = left === undefined ? undefined : constantNumber(value.right, sourceFile, new Set(seen));
    return right === undefined ? undefined : apply(left, right);
  }
  return undefined;
}

/**
 * 시간 자리에 놓인 식이 파일 안에서 정한 0 아닌 숫자를 낼 수 있는지 본다. 조건식은 어느 갈래든, 기본값 연산(`??`·`||`)은 오른쪽을
 * 본다. 0은 "기다리지 않음"이라 시간 값을 짓지 않는다. 매개변수·`let`이 섞인 계산(`n * 1000`)은 단위 변환이라 보지 않는다.
 */
function isNumericTimeLiteral(node, sourceFile) {
  const value = unwrap(node);
  if (value === undefined) return false;
  if (ts.isConditionalExpression(value)) {
    return isNumericTimeLiteral(value.whenTrue, sourceFile) || isNumericTimeLiteral(value.whenFalse, sourceFile);
  }
  if (
    ts.isBinaryExpression(value) &&
    (value.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken || value.operatorToken.kind === ts.SyntaxKind.BarBarToken)
  ) {
    return isNumericTimeLiteral(value.right, sourceFile);
  }
  const number = constantNumber(value, sourceFile, new Set());
  return number !== undefined && !Number.isNaN(number) && number !== 0;
}

/** 값을 넣는 대입 연산자. 복합 대입(`+=`)도 시간 값을 새로 짓는다. */
const ASSIGNMENTS = new Set([
  ts.SyntaxKind.EqualsToken,
  ts.SyntaxKind.PlusEqualsToken,
  ts.SyntaxKind.MinusEqualsToken,
  ts.SyntaxKind.AsteriskEqualsToken,
  ts.SyntaxKind.QuestionQuestionEqualsToken,
  ts.SyntaxKind.BarBarEqualsToken,
]);

/** 대입 왼쪽의 이름(`timeout = …`·`o.timeout = …`). */
function assignedName(left) {
  if (ts.isIdentifier(left)) return left.text;
  if (ts.isPropertyAccessExpression(left)) return left.name.text;
  return undefined;
}

/** 계산된 열쇠(`{ ['staleTime']: … }`)까지 포함한 객체 속성 이름. */
function assignmentKey(node) {
  const name = propertyName(node);
  if (name !== undefined) return name;
  if (ts.isComputedPropertyName(node.name) && ts.isStringLiteralLike(node.name.expression)) return node.name.expression.text;
  return undefined;
}

export function timeLiteralFinding(node, sourceFile) {
  const literal = (value) => isNumericTimeLiteral(value, sourceFile);
  if (ts.isPropertyAssignment(node) && TIME_KEYS.has(assignmentKey(node) ?? "") && literal(node.initializer)) {
    return { node, what: `'${assignmentKey(node)}'` };
  }
  if (ts.isShorthandPropertyAssignment(node) && TIME_KEYS.has(node.name.text) && literal(node.name)) {
    return { node, what: `'${node.name.text}'` };
  }
  if (ts.isBindingElement(node) && node.initializer !== undefined && literal(node.initializer)) {
    // 이름을 바꾼 구조분해(`{ delay: d = 300 }`)는 열쇠 쪽 이름이 시간 자리다.
    const key = node.propertyName !== undefined && ts.isIdentifier(node.propertyName) ? node.propertyName.text : undefined;
    const name = ts.isIdentifier(node.name) ? node.name.text : undefined;
    const slot = [key, name].find((candidate) => candidate !== undefined && TIME_KEYS.has(candidate));
    if (slot !== undefined) return { node, what: `'${slot}'` };
  }
  if (
    (ts.isParameter(node) || ts.isPropertyDeclaration(node) || ts.isVariableDeclaration(node)) &&
    ts.isIdentifier(node.name) &&
    TIME_KEYS.has(node.name.text) &&
    literal(node.initializer)
  ) {
    return { node, what: `'${node.name.text}'` };
  }
  if (ts.isBinaryExpression(node) && ASSIGNMENTS.has(node.operatorToken.kind) && TIME_KEYS.has(assignedName(node.left) ?? "") && literal(node.right)) {
    return { node, what: `대입 '${assignedName(node.left)}'` };
  }
  if (ts.isJsxAttribute(node) && ts.isIdentifier(node.name) && TIME_KEYS.has(node.name.text)) {
    const value = node.initializer;
    if (value !== undefined && ts.isJsxExpression(value) && literal(value.expression)) {
      return { node, what: `JSX '${node.name.text}'` };
    }
  }
  if (ts.isCallExpression(node) && TIME_CALLS.has(calleeName(node) ?? "") && node.arguments.some(literal)) {
    return { node, what: `'${calleeName(node)}(…)'` };
  }
  return undefined;
}
