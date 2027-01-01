/** @module 책임: 고른 공고의 명단을 한 번에 읽는 공개 operation(`listAuctionRosters`)을 검증된 transport로 조회한다. */
import {
  auctionRostersV1Operations,
  type AuctionRostersV1Response
} from '@eatbid/contracts/api/v1/auctions';

import type { ContractRequest } from '../_transport/request-contract';

export interface AuctionRostersInput {
  readonly ids: readonly string[];
  readonly signal?: AbortSignal;
}

/**
 * 없는 공고와 명단이 아직인 공고는 공고마다 상태로 온다. 예상된 실패가 없어 그 밖의 실패는 던진다. 하한미달 판정을 모르는 옛 서버는 400으로 답하므로 판정 없이
 * 한 번 더 묻는다.
 */
export async function listAuctionRostersWith(
  request: ContractRequest,
  { ids, signal }: AuctionRostersInput
): Promise<AuctionRostersV1Response> {
  const operation = auctionRostersV1Operations.listAuctionRosters;
  const query = { ids: [...ids] };
  try {
    return await request({
      operation,
      path: undefined,
      query: { ...query, include: ['below-floor'] },
      signal
    });
  } catch (error) {
    if (request.isProblem(error) && error.status === 400)
      return await request({ operation, path: undefined, query, signal });
    throw error;
  }
}
