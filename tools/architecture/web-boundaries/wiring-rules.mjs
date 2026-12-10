/**
 * @module 책임: 프론트 배선의 "주인 한 곳" 규칙(가이드 대조 #570)을 파일 하나씩 모아 판정하는 입구다. 규칙마다 허용 자리와 "대신
 * 쓸 것"을 오류 문구에 함께 적는다(가이드 R46). 규칙 판정은 규칙별 모듈이 소유한다.
 */
import ts from "typescript";
import { WEB_BOUNDARY_RULES } from "./policy.mjs";
import { propertyName } from "./ast-names.mjs";
import { QUERY_POLICY_OWNER_PATH, queryPolicyOverrides } from "./query-policy-rule.mjs";
import { TIME_POLICY_OWNER, timeLiteralFinding } from "./time-literal-rule.mjs";
import { externalUrlFinding, routeHandJoinFinding } from "./url-rules.mjs";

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
    const route = routeHandJoinFinding(node, displayPath);
    if (route !== undefined) {
      out.push({
        rule: WEB_BOUNDARY_RULES.ROUTE_HAND_JOIN,
        node: route.node,
        reason: `화면 주소 ${route.what}를 손으로 이을 수 없습니다. 값이 끼는 주소는 한 번만 써도 builder로 만듭니다: 다른 화면으로 가는 주소(query 포함)는 src/routing/<resource>.ts(예: buildAuctionRoute), 그 화면 안에서만 바꾸는 검색 상태 query는 같은 segment의 _utils/<name>-search.ts. routing을 부를 수 없는 entities·shared·api에서는 href를 app·capabilities에서 만들어 인자로 받습니다. 값이 없는 주소는 typed literal로 둡니다.`,
      });
    }
    const external = externalUrlFinding(node, displayPath);
    if (external !== undefined) {
      out.push({
        rule: WEB_BOUNDARY_RULES.EXTERNAL_URL_LITERAL,
        node: external.node,
        reason: `바깥 주소 '${external.what}'를 여기 적을 수 없습니다. apps/web/src/shared/lib/external-urls.ts에 이름 붙인 값을 두고 가져다 씁니다.`,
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
