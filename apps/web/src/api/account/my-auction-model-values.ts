/**
 * @module 책임: 고른 사업장들의 지난 공고마다 값 방식별 값과 재생 낙찰(`getMyAuctionModelValues`)을 계약 경로로 읽고, 이 계정의 것이 아닌 사업장을 결과
 * 값으로 돌려준다.
 */
import {
  myAuctionModelValuesV1Operations,
  type MyAuctionModelValuesV1Response
} from '@eatbid/contracts/api/v1/me';

import type { ContractRequest } from '../_transport/request-contract';

export interface MyAuctionModelValuesInput {
  readonly businessIds: readonly string[];
  readonly auctionIds: readonly string[];
}

export type MyAuctionModelValuesRead =
  | { readonly kind: 'values'; readonly response: MyAuctionModelValuesV1Response }
  | { readonly kind: 'forbidden' };

export async function getMyAuctionModelValuesWith(
  request: ContractRequest,
  input: MyAuctionModelValuesInput & { readonly signal?: AbortSignal }
): Promise<MyAuctionModelValuesRead> {
  try {
    const response = await request({
      operation: myAuctionModelValuesV1Operations.getMyAuctionModelValues,
      path: undefined,
      query: {
        businessId: [...input.businessIds],
        auctionId: [...input.auctionIds],
        include: ['replay-outcome']
      },
      signal: input.signal
    });
    return { kind: 'values', response };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}
