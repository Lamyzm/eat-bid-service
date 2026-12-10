/** @module 책임: 등록 사업장 하나가 열린 공고 하나에 받을 값 operation을 계약 query로 호출하고 권한 없음을 결과 값으로 돌려준다. */
import {
  myBusinessBidValueV1Operations,
  type BusinessBidValueV1Response
} from '@eatbid/contracts/api/v1/me';

import type { ContractRequest } from '../_transport/request-contract';

/**
 * 확장 패널과 같은 operation이다. 개찰 전 공고 상세가 사업장마다 확장과 같은 값을 보이려면 같은 답을 읽어야 한다(#314). 값은 지금 운영자에게만
 * 열려 있어 403은 실패가 아니라 "이 사람에게는 값이 없다"는 상태다. 사라진 사업장의 404도 그 사업장 하나의 사정이라 값으로 돌려준다.
 */
export type BusinessBidValueRead =
  | { readonly kind: 'answered'; readonly response: BusinessBidValueV1Response }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'not-found' };

export interface BusinessBidValueInput {
  readonly businessId: string;
  /** eaT 공고번호-차수다. 정체성이 아니라 열린 공고를 찾는 조회 키다(AGENTS 2). */
  readonly bidNo: string;
  readonly signal?: AbortSignal;
}

export async function getBusinessBidValueWith(
  request: ContractRequest,
  input: BusinessBidValueInput
): Promise<BusinessBidValueRead> {
  const operation = myBusinessBidValueV1Operations.getMyBusinessBidValue;
  // 값 칸을 넣을 공고와 같은 판정(`valued`)으로 받는다(#533). 이 값을 모르는 옛 server는 400을 내므로 server 배포 뒤의 web만 보낸다.
  const query = operation.querySchema.parse({ bidNo: input.bidNo, include: 'business-value' });
  try {
    const response = await request({
      operation,
      path: { businessId: input.businessId },
      query,
      signal: input.signal
    });
    return { kind: 'answered', response };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    throw error;
  }
}
