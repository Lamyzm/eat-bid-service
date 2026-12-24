/**
 * @module 책임: 업체 하나의 머리·요약(`getFirmProfile`)을 보는 범위와 함께 계약 경로로 읽고, 없는 업체와 거절된 범위를 예외가 아닌 결과 값으로 돌려준다(#1005).
 */
import {
  firmV1Operations,
  type FirmProfileQuery,
  type FirmProfileV1Response
} from '@eatbid/contracts/api/v1/firms';

import type { ContractRequest } from '../_transport/request-contract';

export type FirmProfileRead =
  | { readonly kind: 'profile'; readonly response: FirmProfileV1Response }
  | { readonly kind: 'not-found' }
  | { readonly kind: 'invalid-scope' };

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
    // `collected`를 모르는 옛 server(배포가 web보다 늦은 틈)는 strict 입력이라 400으로 거절한다. 그 값만 빼고 다시 읽는다(#1359).
    if (
      request.isProblem(error) &&
      error.status === 400 &&
      input.query.include?.includes('collected') === true
    ) {
      const include = input.query.include.filter((part) => part !== 'collected');
      return await getFirmProfileWith(request, { ...input, query: { ...input.query, include } });
    }
    // 꼴은 맞지만 없는 낙찰 방식 id처럼 서버가 거절한 범위다. 화면이 기본 범위로 다시 읽는다.
    if (request.isProblem(error) && error.status === 400) return { kind: 'invalid-scope' };
    throw error;
  }
}
