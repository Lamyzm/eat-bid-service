/**
 * @module 책임: 프론트 배선의 "주인 한 곳" 규칙(가이드 대조 #570)을 파일 하나씩 모아 판정하는 입구다. 규칙마다 허용 자리와 "대신
 * 쓸 것"을 오류 문구에 함께 적는다(가이드 R46). 규칙 판정은 규칙별 모듈이 소유한다.
 */
import ts from "typescript";
import { WEB_BOUNDARY_RULES } from "./policy.mjs";
import { propertyName } from "./ast-names.mjs";
import { QUERY_POLICY_OWNER_PATH, queryPolicyOverrides } from "./query-policy-rule.mjs";
import { TIME_POLICY_OWNER, timeLiteralFinding } from "./time-literal-rule.mjs";

/** 파일 하나의 배선 규칙 위반을 `{ rule, node, reason }`로 돌려준다. 경로는 저장소 기준 `/` 표기다. */
export function wiringFindings(sourceFile, displayPath) {
  const out = [];
  const policyOwner = QUERY_POLICY_OWNER_PATH.test(displayPath);
  const timeOwner = displayPath === TIME_POLICY_OWNER;
  const visit = (node) => {
    const time = timeOwner ? undefined : timeLiteralFinding(node, sourceFile);
    if (time !== undefined) {
      out.push({
        rule: WEB_BOUNDARY_RULES.TIME_LITERAL,
        node: time.node,
        reason: `시간 값 ${time.what}에 숫자를 바로 적을 수 없습니다. apps/web/src/shared/lib/time-policy.ts에 이름 붙인 값을 두고 가져다 씁니다.`,
      });
    }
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
