/**
 * @module 책임: 업체 찾기(`searchFirms`) 한 쪽을 계약 경로로 읽고, 오늘 검색 횟수를 다 쓴 429를 예외가 아닌 결과 값으로 돌려준다(#1005).
 */
import { firmV1Operations, type FirmSearchV1Response } from '@eatbid/contracts/api/v1/firms';

import type { ContractRequest } from '../_transport/request-contract';

export type FirmSearchRead =
  | { readonly kind: 'page'; readonly response: FirmSearchV1Response }
  | { readonly kind: 'limit' };

export async function searchFirmsWith(
  request: ContractRequest,
  input: { readonly q: string; readonly cursor?: string; readonly signal?: AbortSignal }
): Promise<FirmSearchRead> {
  try {
    const response = await request({
      operation: firmV1Operations.searchFirms,
      path: undefined,
      query: input.cursor === undefined ? { q: input.q } : { q: input.q, cursor: input.cursor },
      signal: input.signal
    });
    return { kind: 'page', response };
  } catch (error) {
    // 계정당 하루 검색 횟수 한도다(ADR 0099 결정 6). 화면이 할 말이 정해진 실패라 값으로 돌려준다.
    if (request.isProblem(error) && error.status === 429) return { kind: 'limit' };
    throw error;
  }
}
