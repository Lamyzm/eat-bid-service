/**
 * @module 책임: 넣을 공고 펼침판이 읽는 세 개인 조회(보이는 쪽의 값, 개찰 전에 넣은 공고, 지난 1년 넣은 공고 요약)를 계약 query로 호출하고, 남의 사업장(403)을 결과 값으로
 * 돌려준다(#1249).
 */
import {
  myBidHistorySummaryV1Operations,
  myEnteredAuctionsV1Operations,
  myNoticeValuesV1Operations,
  type MyBidHistorySummaryV1Response,
  type MyEnteredAuctionsV1Response,
  type MyNoticeValuesV1Response
} from '@eatbid/contracts/api/v1/me';

import type { ContractRequest } from '../_transport/request-contract';
import type { ForbiddenRead } from './home';

export type MyNoticeValuesRead =
  | { readonly kind: 'values'; readonly response: MyNoticeValuesV1Response }
  | ForbiddenRead;
export type MyEnteredAuctionsRead =
  | { readonly kind: 'entered'; readonly response: MyEnteredAuctionsV1Response }
  | ForbiddenRead;
export type MyBidHistoryRead =
  | { readonly kind: 'history'; readonly response: MyBidHistorySummaryV1Response }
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
    // 열어야 정해지는 값을 계산 전과 따로 받는다(ADR 0142).
    include: ['not-opened'],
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

/** 답에 없는 공고는 넣지 않은 공고가 아니라 넣었는지 모르는 공고다. 부르는 쪽은 있는 것만 `넣음`으로 보인다(PDR-0042 결정 7). */
export async function listMyEnteredAuctionsWith(
  request: ContractRequest,
  input: BusinessInput
): Promise<MyEnteredAuctionsRead> {
  const operation = myEnteredAuctionsV1Operations.listMyEnteredAuctions;
  const query = operation.querySchema.parse(businessQuery(input.businessIds));
  try {
    return {
      kind: 'entered',
      response: await request({ operation, path: undefined, query, signal: input.signal })
    };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}

export async function summarizeMyBidHistoryWith(
  request: ContractRequest,
  input: BusinessInput
): Promise<MyBidHistoryRead> {
  const operation = myBidHistorySummaryV1Operations.summarizeMyBidHistory;
  const query = operation.querySchema.parse(businessQuery(input.businessIds));
  try {
    return {
      kind: 'history',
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
    summarizeMyBidHistoryFromServer: async (
      businessIds: readonly string[]
    ): Promise<MyBidHistoryRead> => await summarizeMyBidHistoryWith(request, { businessIds })
  };
}
