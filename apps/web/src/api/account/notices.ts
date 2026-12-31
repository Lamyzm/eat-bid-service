/**
 * @module 책임: 마감 전 공고에 덧붙는 개인 조회(보이는 쪽의 값, 값이 있는지, 개찰 전에 넣은 공고, 지난 1년 넣은 공고 요약)를 계약 query로 호출하고, 남의 사업장(403)을
 * 결과 값으로 돌려준다(#1249).
 */
import {
  myBidHistorySummaryV1Operations,
  myEnteredAuctionsV1Operations,
  myNoticeValueStatesV1Operations,
  myNoticeValuesV1Operations,
  type MyBidHistorySummaryV1Response,
  type MyEnteredAuctionsV1Response,
  type MyNoticeValueStatesV1Response,
  type MyNoticeValuesV1Response
} from '@eatbid/contracts/api/v1/me';

import type { ContractRequest } from '../_transport/request-contract';
import type { ForbiddenRead } from './home';

export type MyNoticeValuesRead =
  | { readonly kind: 'values'; readonly response: MyNoticeValuesV1Response }
  | ForbiddenRead;
export type MyNoticeValueStatesRead =
  | { readonly kind: 'states'; readonly response: MyNoticeValueStatesV1Response }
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

/** 공고마다 값이 있는지만 묻는다. 금액을 싣지 않으므로 값 장부에 남지 않아 화면에 값을 보이기 전에 불러도 된다. */
export async function listMyNoticeValueStatesWith(
  request: ContractRequest,
  input: BusinessInput & { readonly auctionIds: readonly string[] }
): Promise<MyNoticeValueStatesRead> {
  const operation = myNoticeValueStatesV1Operations.listMyNoticeValueStates;
  const query = operation.querySchema.parse({
    ids: [...input.auctionIds],
    ...businessQuery(input.businessIds)
  });
  try {
    return {
      kind: 'states',
      response: await request({ operation, path: undefined, query, signal: input.signal })
    };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}

/**
 * 넣은 공고와 넣은 금액이다. 새 화면이 먼저 배포되면 옛 서버가 `amounts`를 몰라 400으로 거절하므로, 그때는 금액 없이 다시 묻는다. 화면은 금액을 모르는 공고에 `넣음`만
 * 쓴다.
 */
export async function listMyEnteredAmountsWith(
  request: ContractRequest,
  input: BusinessInput
): Promise<MyEnteredAuctionsRead> {
  const operation = myEnteredAuctionsV1Operations.listMyEnteredAuctions;
  const query = operation.querySchema.parse({
    ...businessQuery(input.businessIds),
    include: ['amounts']
  });
  try {
    return {
      kind: 'entered',
      response: await request({ operation, path: undefined, query, signal: input.signal })
    };
  } catch (error) {
    if (!request.isProblem(error)) throw error;
    if (error.status === 403) return { kind: 'forbidden' };
    if (error.status === 400) return await listMyEnteredAuctionsWith(request, input);
    throw error;
  }
}

/** RSC가 요청 쿠키로 읽는 입구다. 서버 요청은 `server.ts`만 갖고 있어 넘겨받는다. */
export function noticeServerReadsWith(request: ContractRequest) {
  return {
    summarizeMyBidHistoryFromServer: async (
      businessIds: readonly string[]
    ): Promise<MyBidHistoryRead> => await summarizeMyBidHistoryWith(request, { businessIds }),
    listMyEnteredAmountsFromServer: async (
      businessIds: readonly string[]
    ): Promise<MyEnteredAuctionsRead> => await listMyEnteredAmountsWith(request, { businessIds }),
    listMyNoticeValueStatesFromServer: async (input: {
      readonly businessIds: readonly string[];
      readonly auctionIds: readonly string[];
    }): Promise<MyNoticeValueStatesRead> => await listMyNoticeValueStatesWith(request, input)
  };
}
