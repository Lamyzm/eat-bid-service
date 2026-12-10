/**
 * @module 책임: 프론트 배선의 "주인 한 곳" 규칙(가이드 대조 #570)을 파일 하나씩 판정한다. 규칙마다 허용 자리와 "대신 쓸 것"을
 * 오류 문구에 함께 적는다(가이드 R46).
 */
import ts from "typescript";
import { WEB_BOUNDARY_RULES } from "./policy.mjs";

/** 쿼리·뮤테이션 옵션 객체임을 알려 주는 열쇠. 이 열쇠가 있는 객체 literal에서만 정책 열쇠를 본다. */
const QUERY_OPTION_MARKERS = new Set(["queryKey", "queryFn", "mutationFn", "mutationKey"]);

/** 재시도·신선도·다시 읽기 정책. 화면마다 적으면 같은 실패가 자리마다 다른 횟수로 돈다(가이드 0절 "하지 말 것"). */
const QUERY_POLICY_KEYS = new Set([
  "retry",
  "retryDelay",
  "retryOnMount",
  "staleTime",
  "gcTime",
  "refetchOnWindowFocus",
  "refetchOnReconnect",
  "refetchInterval",
  "networkMode",
  "throwOnError",
]);

/**
 * 정책을 적을 수 있는 자리. 전역 기본값은 QueryClient 한 곳, endpoint별 예외(예: 계산 조회의 재시도 금지)는 그 endpoint의
 * `queryOptions`를 소유한 resource `queries.ts`다. 화면·hook은 받은 옵션을 그대로 쓴다.
 */
const QUERY_POLICY_OWNER = /^apps\/web\/src\/(?:shell\/providers\/query-client\.ts|api\/[^/]+\/queries\.ts)$/;

function propertyName(property) {
  if (!ts.isPropertyAssignment(property) && !ts.isShorthandPropertyAssignment(property) && !ts.isMethodDeclaration(property)) return undefined;
  const name = property.name;
  return ts.isIdentifier(name) || ts.isStringLiteralLike(name) ? name.text : undefined;
}

/**
 * 옵션 객체를 받는 TanStack 호출. 저장소 관용구는 `useQuery({ ...xQueries.y(), enabled })`라 객체 literal에 표시 열쇠가 없으므로
 * 이 호출의 인자 안(배열·객체로 감싼 깊이 포함)에 있는 객체 literal도 옵션 객체로 본다.
 */
const QUERY_OPTION_CALLS = new Set([
  "useQuery",
  "useQueries",
  "useSuspenseQuery",
  "useSuspenseQueries",
  "useInfiniteQuery",
  "useSuspenseInfiniteQuery",
  "useMutation",
  "queryOptions",
  "infiniteQueryOptions",
  "mutationOptions",
  "fetchQuery",
  "prefetchQuery",
  "ensureQueryData",
  "fetchInfiniteQuery",
  "prefetchInfiniteQuery",
  "ensureInfiniteQueryData",
  "setQueryDefaults",
  "setMutationDefaults",
  "setDefaultOptions",
]);

function calleeName(call) {
  const callee = call.expression;
  if (ts.isIdentifier(callee)) return callee.text;
  if (ts.isPropertyAccessExpression(callee)) return callee.name.text;
  return undefined;
}

/** 객체 literal이 옵션 호출의 인자 안에 있는지 본다. 함수 경계를 넘으면 다른 문맥이라 멈춘다. */
function insideQueryOptionCall(node) {
  let current = node;
  while (current.parent !== undefined) {
    const parent = current.parent;
    if (ts.isCallExpression(parent)) return parent.arguments.includes(current) && QUERY_OPTION_CALLS.has(calleeName(parent) ?? "");
    if (ts.isNewExpression(parent)) {
      return ts.isIdentifier(parent.expression) && parent.expression.text === "QueryClient";
    }
    if (ts.isFunctionLike(parent) || ts.isSourceFile(parent)) return false;
    current = parent;
  }
  return false;
}

function queryPolicyOverrides(node) {
  if (!ts.isObjectLiteralExpression(node)) return [];
  const names = node.properties.map(propertyName);
  const marked = names.some((name) => name !== undefined && QUERY_OPTION_MARKERS.has(name));
  if (!marked && !insideQueryOptionCall(node)) return [];
  return node.properties.filter((property) => QUERY_POLICY_KEYS.has(propertyName(property) ?? ""));
}

/** 파일 하나의 배선 규칙 위반을 `{ rule, node, reason }`로 돌려준다. 경로는 저장소 기준 `/` 표기다. */
export function wiringFindings(sourceFile, displayPath) {
  const out = [];
  const policyOwner = QUERY_POLICY_OWNER.test(displayPath);
  const visit = (node) => {
    if (!policyOwner) {
      for (const property of queryPolicyOverrides(node)) {
        out.push({
          rule: WEB_BOUNDARY_RULES.QUERY_POLICY_OWNER,
          node: property,
          reason: `쿼리 정책 '${propertyName(property)}'은 화면에서 적을 수 없습니다. 전역 기본값은 shell/providers/query-client.ts, endpoint별 예외는 api/<resource>/queries.ts의 queryOptions에 둡니다.`,
        });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return out;
}
