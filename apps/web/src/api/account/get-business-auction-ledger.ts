/** @module 책임: 사업장별 공고 장부 operation을 계약 query로 호출하고, 사라진 사업장을 예외가 아닌 결과 값으로 돌려준다. */
import {
  auctionLedgerV1Operations,
  type AuctionLedgerV1Response
} from '@eatbid/contracts/api/v1/me';

import type { ContractRequest } from '../_transport/request-contract';

/**
 * 목록을 읽은 뒤 다른 창에서 사업장을 지우면 장부가 404를 준다. 그 사업장 하나만 빠진 것이라 화면 전체를 실패로 만들지 않도록
 * 값으로 돌려준다. 403은 장애가 아니라 "이 계정으로는 볼 수 없다"는 상태라 값으로 돌려 화면이 다른 계정으로 들어갈 길을 보이게 한다.
 * 그 밖의 실패는 그대로 던져 화면의 실패 갈래가 다룬다.
 */
export type BusinessAuctionLedgerRead =
  | { readonly kind: 'ledger'; readonly response: AuctionLedgerV1Response }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'not-found' };

export interface BusinessAuctionLedgerInput {
  readonly businessId: string;
  /** KST 달(`2026-01`)이다. 두 달을 모두 포함하고 12달을 넘기지 않는다. */
  readonly fromMonth: string;
  readonly throughMonth: string;
  /** 참이면 입금 확인 전 줄에 미리 낸 값(`beforePass`)을 함께 받는다. 그 칸을 그리는 화면만 켠다(#394). */
  readonly includeBeforePass?: boolean;
  /** 참이면 이용권 전 값에 더해 줄마다 낙찰방식(`awardMethod`)을 받는다. 월별 보고가 셈할 공고를 고른다(#1147). */
  readonly includeReport?: boolean;
  readonly signal?: AbortSignal;
}

export async function getBusinessAuctionLedgerWith(
  request: ContractRequest,
  input: BusinessAuctionLedgerInput
): Promise<BusinessAuctionLedgerRead> {
  const operation = auctionLedgerV1Operations.getBusinessAuctionLedger;
  try {
    const response = await request({
      operation,
      path: { businessId: input.businessId },
      query: {
        fromMonth: input.fromMonth,
        throughMonth: input.throughMonth,
        ...(input.includeReport === true
          ? { include: 'report' as const }
          : input.includeBeforePass === true
            ? { include: 'before-pass' as const }
            : {})
      },
      signal: input.signal
    });
    return { kind: 'ledger', response };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}
