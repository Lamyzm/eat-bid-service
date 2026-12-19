/** @module 책임: 기관별 공고 장부 operation을 계약 경로로 호출하고, 없는 기관을 예외가 아닌 결과 값으로 돌려준다. */
import { auctionLedgerV1Operations } from '@eatbid/contracts/api/v1/me';

import type { ContractRequest } from '../_transport/request-contract';
import type { BusinessAuctionLedgerRead } from './get-business-auction-ledger';

export interface OrganizationAuctionLedgerInput {
  readonly organizationId: string;
  /**
   * `winner`면 낙찰 줄에 낙찰 업체 이름 칸이 붙고(학교 화면 #315), `winner-party`면 그 칸에 업체 id까지 붙는다(#1119). 새 칸은 옛
   * web과 섞인 배포 중에 응답 검증을 깨지 않도록 요청한 쪽에만 오는 opt-in이다.
   */
  readonly include?: 'winner' | 'winner-party';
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
      query: input.include === undefined ? {} : { include: input.include },
      signal: input.signal
    });
    return { kind: 'ledger', response };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    // 배포 중 `winner-party`를 모르는 옛 server는 400이다. 그 몇 분 동안 학교 화면이 실패로 서지 않게 이름만 싣는 `winner`로
    // 다시 읽는다 — 낙찰 업체 판은 업체 id가 없는 줄을 세지 않을 뿐이다(#1119).
    if (request.isProblem(error) && error.status === 400 && input.include === 'winner-party')
      return await getOrganizationAuctionLedgerWith(request, { ...input, include: 'winner' });
    throw error;
  }
}
