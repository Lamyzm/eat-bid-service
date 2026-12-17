/**
 * @module 책임: 넣을 공고 화면의 세 operation(조건을 건 목록·조건 건수·바뀐 줄)을 계약 query로 호출하고, 남의 사업장(403)을 결과 값으로
 * 돌려준다. 세 호출이 같은 조건 object를 받아 조건 판의 숫자·목록 줄·끼워 넣는 새 줄이 같은 집합을 말하게 한다.
 */
import {
  myBidBoardArrivalsV1Operations,
  myBidBoardFacetsV1Operations,
  myBidBoardV1Operations,
  type MyBidBoardArrivalsV1Response,
  type MyBidBoardFacetsV1Response,
  type MyBidBoardV1Response
} from '@eatbid/contracts/api/v1/me';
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

export type WorkFacetsRead =
  | { readonly kind: 'facets'; readonly response: MyBidBoardFacetsV1Response }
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

export async function getWorkFacetsWith(
  request: ContractRequest,
  input: { readonly conditions: WorkBoardConditions; readonly signal?: AbortSignal }
): Promise<WorkFacetsRead> {
  const operation = myBidBoardFacetsV1Operations.getMyBidBoardFacets;
  const query = operation.querySchema.parse(conditionQuery(input.conditions));
  try {
    return {
      kind: 'facets',
      response: await request({ operation, path: undefined, query, signal: input.signal })
    };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}

/**
 * 바뀐 줄은 조건 없이 계정 범위 전체로 묻는다. 조건 밖의 새 공고도 받아야 머리가 `지금 조건 밖 N건`을 말할 수 있다 — 조건을 실어 물으면
 * 서버가 조건 밖 줄을 빼고 주어 그 사실이 사라진다. 줄 몸과 값은 조건을 실은 목록 읽기(`ids`)로만 받는다.
 */
export async function listWorkArrivalsWith(
  request: ContractRequest,
  input: { readonly sinceBuildId: string; readonly signal?: AbortSignal }
): Promise<MyBidBoardArrivalsV1Response> {
  const operation = myBidBoardArrivalsV1Operations.listMyBidBoardArrivals;
  const query = operation.querySchema.parse({ sinceBuildId: input.sinceBuildId });
  return await request({ operation, path: undefined, query, signal: input.signal });
}
