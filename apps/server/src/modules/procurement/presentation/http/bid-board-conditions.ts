/** @module 책임: 넣을 공고 세 operation이 받은 조건 query를 application 조건 record로 옮기는 순수 변환을 소유한다. */
import type { BidBoardConditionQuery } from "@eatbid/contracts";

import type { BidBoardConditions } from "../../application/bid-board-scope";

/** id는 계약이 양의 10진 문자열로 이미 검증했다. 중복은 한 번으로 접는다 — 같은 사업장을 두 번 보내도 같은 요청이다. */
function ids(values: readonly string[] | undefined): bigint[] | null {
  return values === undefined ? null : [...new Set(values.map((value) => BigInt(value)))];
}

export function bidBoardConditionsOf(query: BidBoardConditionQuery): BidBoardConditions {
  return {
    businessIds: ids(query.businessId),
    eligibilityAreaIds: ids(query.eligibilityAreaId),
    itemAtoms: query.items ?? null,
    includeUnknownItem: query.itemUnknown !== undefined,
    searchText: query.q ?? null,
    due: query.due ?? null,
  };
}
