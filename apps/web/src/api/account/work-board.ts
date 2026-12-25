/**
 * @module 책임: 계정 사업장의 넣을 공고 목록(값 칸 포함)을 조건과 함께 계약 query로 호출하고, 남의 사업장(403)을 결과 값으로 돌려준다. 지역 분석 화면과
 * 공고 상세가 쓴다. 넣을 공고 화면은 전체 공고 목록(`api/auctions`)을 쓴다.
 */
import { myBidBoardV1Operations, type MyBidBoardV1Response } from '@eatbid/contracts/api/v1/me';
import type { AuctionItemAtom } from '@eatbid/contracts/api/v1/auctions';

import type { ContractRequest } from '../_transport/request-contract';

/** 넣을 공고 조건이다. 빈 배열은 그 축을 거르지 않는다는 뜻이라 query에 싣지 않는다. */
export interface WorkBoardConditions {
  readonly businessIds: readonly string[];
  readonly eligibilityAreaIds: readonly string[];
  readonly items: readonly AuctionItemAtom[];
}

export type WorkBoardRead =
  | { readonly kind: 'board'; readonly response: MyBidBoardV1Response }
  // 이 계정의 사업장이 아닌 `businessId`이거나 계정 초기화 전이다. 화면은 권한 없음으로 말한다.
  | { readonly kind: 'forbidden' };

function conditionQuery(conditions: WorkBoardConditions) {
  return {
    ...(conditions.businessIds.length === 0 ? {} : { businessId: [...conditions.businessIds] }),
    ...(conditions.eligibilityAreaIds.length === 0
      ? {}
      : { eligibilityAreaId: [...conditions.eligibilityAreaIds] }),
    // 품목 축을 걸면 품목을 관측하지 못한 공고가 조용히 빠진다. 그 공고는 다른 품목이 아니라 아직 품목을 못 본 공고라 함께 낸다(AGENTS 3).
    ...(conditions.items.length === 0
      ? {}
      : { items: [...conditions.items], itemUnknown: 'include' as const })
  };
}

/**
 * 목록은 계정 사업장의 참가제한지역으로 고르고(`areaBasis=business`) 사업장마다 서버가 고른 값 칸(`business-cells`)을 받는다. 값 칸은
 * 이 읽기가 화면 장부를 함께 남긴다(ADR 0062). 바뀐 줄의 값도 이 길(`ids`)로만 받는다 — 값이 장부 밖으로 새지 않게.
 */
export async function getWorkBoardWith(
  request: ContractRequest,
  input: {
    readonly conditions: WorkBoardConditions;
    readonly ids?: readonly string[];
    readonly signal?: AbortSignal;
  }
): Promise<WorkBoardRead> {
  const operation = myBidBoardV1Operations.getMyBidBoard;
  const query = operation.querySchema.parse({
    ...conditionQuery(input.conditions),
    ...(input.ids === undefined ? {} : { ids: [...input.ids] }),
    areaBasis: 'business',
    include: ['business-cells', 'value-models']
  });
  try {
    return {
      kind: 'board',
      response: await request({ operation, path: undefined, query, signal: input.signal })
    };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}
