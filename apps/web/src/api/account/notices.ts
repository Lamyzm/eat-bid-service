/**
 * @module 책임: 넣을 공고 펼침판이 읽는 두 개인 조회(보이는 쪽의 값, 최근 넣은 지역)를 계약 query로 호출하고, 남의 사업장(403)을 결과 값으로
 * 돌려준다(#1249).
 */
import {
  myNoticeValuesV1Operations,
  myRecentBidAreasV1Operations,
  type MyNoticeValuesV1Response,
  type MyRecentBidAreasV1Response
} from '@eatbid/contracts/api/v1/me';

import type { ContractRequest } from '../_transport/request-contract';
import type { ForbiddenRead } from './home';

export type MyNoticeValuesRead =
  | { readonly kind: 'values'; readonly response: MyNoticeValuesV1Response }
  | ForbiddenRead;
export type MyRecentBidAreasRead =
  | { readonly kind: 'areas'; readonly response: MyRecentBidAreasV1Response }
  | ForbiddenRead;

interface BusinessInput {
  /** 고른 사업장이다. 비면 계정의 모든 사업장이다. */
  readonly businessIds: readonly string[];
  readonly signal?: AbortSignal;
}

function businessQuery(businessIds: readonly string[]) {
  return businessIds.length === 0 ? {} : { businessId: [...businessIds] };
}

/** 값은 보이는 쪽의 공고에만 묻는다. 물은 공고가 그 사이 마감되면 응답에서 빠진다. */
export async function getMyNoticeValuesWith(
  request: ContractRequest,
  input: BusinessInput & { readonly auctionIds: readonly string[] }
): Promise<MyNoticeValuesRead> {
  const operation = myNoticeValuesV1Operations.getMyNoticeValues;
  const query = operation.querySchema.parse({
    ids: [...input.auctionIds],
    ...businessQuery(input.businessIds)
  });
  try {
    return {
      kind: 'values',
      response: await request({ operation, path: undefined, query, signal: input.signal })
    };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}

export async function listMyRecentBidAreasWith(
  request: ContractRequest,
  input: BusinessInput
): Promise<MyRecentBidAreasRead> {
  const operation = myRecentBidAreasV1Operations.listMyRecentBidAreas;
  const query = operation.querySchema.parse(businessQuery(input.businessIds));
  try {
    return {
      kind: 'areas',
      response: await request({ operation, path: undefined, query, signal: input.signal })
    };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}

/** RSC가 요청 쿠키로 읽는 입구다. 서버 요청은 `server.ts`만 갖고 있어 넘겨받는다. */
export function noticeServerReadsWith(request: ContractRequest) {
  return {
    listMyRecentBidAreasFromServer: async (
      businessIds: readonly string[]
    ): Promise<MyRecentBidAreasRead> => await listMyRecentBidAreasWith(request, { businessIds })
  };
}
