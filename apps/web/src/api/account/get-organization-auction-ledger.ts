/** @module 책임: 기관별 공고 장부 operation을 계약 경로로 호출하고, 없는 기관을 예외가 아닌 결과 값으로 돌려준다. */
import { auctionLedgerV1Operations } from '@eatbid/contracts/api/v1/me';

import type { ContractRequest } from '../_transport/request-contract';
import type { BusinessAuctionLedgerRead } from './get-business-auction-ledger';

export interface OrganizationAuctionLedgerInput {
  readonly organizationId: string;
  readonly signal?: AbortSignal;
}

/**
 * 공고 상세가 사업장별 값을 결과 화면과 같은 장부 줄에서 읽는 길이다(#307). 기관 404는 공고가 가리킨 기관이 장부의 활성 build에 아직
 * 없다는 뜻이라 화면 전체를 실패로 만들지 않고 값으로 돌려준다. 결과 모양은 사업장별 장부와 같다.
 */
export async function getOrganizationAuctionLedgerWith(
  request: ContractRequest,
  input: OrganizationAuctionLedgerInput
): Promise<BusinessAuctionLedgerRead> {
  const operation = auctionLedgerV1Operations.getOrganizationAuctionLedger;
  try {
    const response = await request({
      operation,
      path: { organizationId: input.organizationId },
      query: undefined,
      signal: input.signal
    });
    return { kind: 'ledger', response };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    throw error;
  }
}
