/** @module 책임: 기관별 공고 장부 operation을 낙찰 업체 칸과 함께 호출하고, 없는 기관을 예외가 아닌 결과 값으로 돌려준다. */
import {
  auctionLedgerV1Operations,
  type AuctionLedgerV1Response
} from '@eatbid/contracts/api/v1/me';

import type { ContractRequest } from '../_transport/request-contract';

/**
 * 주소의 기관 id가 없는 기관이면 장부가 404를 준다. 학교 화면은 그것을 `notFound()`로 보내야 하므로 값으로 돌려준다. 그 밖의
 * 실패는 그대로 던져 화면의 실패 갈래가 다룬다.
 */
export type OrganizationAuctionLedgerRead =
  | { readonly kind: 'ledger'; readonly response: AuctionLedgerV1Response }
  | { readonly kind: 'not-found' };

export interface OrganizationAuctionLedgerInput {
  readonly organizationId: string;
  readonly signal?: AbortSignal;
}

/** 학교 화면은 지난 공고마다 낙찰 업체 이름을 보이므로 늘 `include=winner`로 부른다. */
export async function getOrganizationAuctionLedgerWith(
  request: ContractRequest,
  input: OrganizationAuctionLedgerInput
): Promise<OrganizationAuctionLedgerRead> {
  const operation = auctionLedgerV1Operations.getOrganizationAuctionLedger;
  try {
    const response = await request({
      operation,
      path: { organizationId: input.organizationId },
      query: { include: 'winner' },
      signal: input.signal
    });
    return { kind: 'ledger', response };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    throw error;
  }
}
