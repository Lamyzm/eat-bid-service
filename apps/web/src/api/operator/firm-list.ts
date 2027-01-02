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
      // 추천이 나오는 공고의 수는 물은 요청에만 실린다. 배포가 겹치는 동안의 옛 서버는 이 경로의 query를 읽지 않아 400 없이 그 수만 빠진다.
      query: { include: 'recommendable-bids' },
      signal: input.signal
    });
    return { kind: 'firms', response };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}
