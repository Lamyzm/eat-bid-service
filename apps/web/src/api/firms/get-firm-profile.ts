/**
 * @module 책임: 업체 하나의 머리·요약(`getFirmProfile`)을 보는 범위와 함께 계약 경로로 읽고, 없는 업체를 예외가 아닌 결과 값으로 돌려준다(#1005).
 */
import {
  firmV1Operations,
  type FirmProfileQuery,
  type FirmProfileV1Response
} from '@eatbid/contracts/api/v1/firms';

import type { ContractRequest } from '../_transport/request-contract';

export type FirmProfileRead =
  | { readonly kind: 'profile'; readonly response: FirmProfileV1Response }
  | { readonly kind: 'not-found' };

export async function getFirmProfileWith(
  request: ContractRequest,
  input: {
    readonly supplierPartyId: string;
    readonly query: FirmProfileQuery;
    readonly signal?: AbortSignal;
  }
): Promise<FirmProfileRead> {
  try {
    const response = await request({
      operation: firmV1Operations.getFirmProfile,
      path: { supplierPartyId: input.supplierPartyId },
      query: input.query,
      signal: input.signal
    });
    return { kind: 'profile', response };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    throw error;
  }
}
