/**
 * @module 책임: 업체 찾기(`searchFirms`) 한 쪽을 계약 경로로 읽고, 오늘 검색 횟수를 다 쓴 429와 사라진 커서의 400을 예외가 아닌 결과 값으로 돌려준다(#1005).
 */
import {
  firmV1Operations,
  type FirmSearchQuery,
  type FirmSearchV1Response
} from '@eatbid/contracts/api/v1/firms';

import type { ContractRequest } from '../_transport/request-contract';
import { withoutCollected } from './without-collected';

export type FirmSearchRead =
  | { readonly kind: 'page'; readonly response: FirmSearchV1Response }
  | { readonly kind: 'limit' }
  | { readonly kind: 'stale-cursor' };

export async function searchFirmsWith(
  request: ContractRequest,
  input: {
    readonly q: string;
    readonly cursor?: string;
    /** 줄마다 주로 낸 지역(#1110)과 숫자가 담은 결과 수집의 범위(#1359)를 함께 받는다(opt-in). */
    readonly include?: FirmSearchQuery['include'];
    readonly signal?: AbortSignal;
  }
): Promise<FirmSearchRead> {
  try {
    const response = await request({
      operation: firmV1Operations.searchFirms,
      path: undefined,
      query: {
        q: input.q,
        ...(input.cursor === undefined ? {} : { cursor: input.cursor }),
        ...(input.include === undefined ? {} : { include: input.include })
      },
      signal: input.signal
    });
    return { kind: 'page', response };
  } catch (error) {
    // 계정당 하루 검색 횟수 한도다(ADR 0099 결정 6). 화면이 할 말이 정해진 실패라 값으로 돌려준다.
    if (request.isProblem(error) && error.status === 429) return { kind: 'limit' };
    if (
      request.isProblem(error) &&
      error.status === 400 &&
      input.include?.includes('collected') === true
    )
      return await searchFirmsWith(request, {
        ...input,
        include: withoutCollected(input.include)
      });
    // 커서 업체가 결과에서 사라졌다(밤 빌드·손으로 고친 주소). 화면이 첫 쪽으로 다시 읽는다.
    if (input.cursor !== undefined && request.isProblem(error) && error.status === 400)
      return { kind: 'stale-cursor' };
    throw error;
  }
}
