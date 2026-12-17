/**
 * @module 책임: 업체 하나가 넣은 공고(`listFirmBids`)를 보는 범위 그대로 계약 경로로 읽고, 없는 업체를 예외가 아닌 결과 값으로 돌려준다(#1005).
 */
import {
  firmV1Operations,
  type FirmBidsQuery,
  type FirmBidsV1Response
} from '@eatbid/contracts/api/v1/firms';

import type { ContractRequest } from '../_transport/request-contract';

export type FirmBidsRead =
  | { readonly kind: 'bids'; readonly response: FirmBidsV1Response }
  | { readonly kind: 'not-found' };

export async function listFirmBidsWith(
  request: ContractRequest,
  input: {
    readonly supplierPartyId: string;
    readonly query: Partial<FirmBidsQuery>;
    readonly signal?: AbortSignal;
  }
): Promise<FirmBidsRead> {
  try {
    const response = await request({
      operation: firmV1Operations.listFirmBids,
      path: { supplierPartyId: input.supplierPartyId },
      query: input.query,
      signal: input.signal
    });
    return { kind: 'bids', response };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    throw error;
  }
}
