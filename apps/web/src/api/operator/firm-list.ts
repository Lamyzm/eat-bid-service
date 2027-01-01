/** @module 책임: 지난달까지 12달 동안 넣은 적이 있는 전국 업체와 목록을 나누는 기준을 계약으로 검증하고 transport 독립으로 읽는다(ADR 0157). */
import {
  operatorFirmListV1Operations,
  type OperatorFirmListV1Response
} from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';

const operations = operatorFirmListV1Operations;

/** 운영자가 아니면 서버가 403을 낸다. 운영 틀이 먼저 막지만, 그사이 권한이 빠진 경우를 장애가 아니라 "볼 수 없음"으로 그린다. */
export type OperatorFirmListRead =
  | { readonly kind: 'firms'; readonly response: OperatorFirmListV1Response }
  | { readonly kind: 'forbidden' };

export async function getOperatorFirmListWith(
  request: ContractRequest,
  input: { readonly signal?: AbortSignal }
): Promise<OperatorFirmListRead> {
  try {
    const response = await request({
      operation: operations.getOperatorFirmList,
      path: undefined,
      query: undefined,
      signal: input.signal
    });
    return { kind: 'firms', response };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}
