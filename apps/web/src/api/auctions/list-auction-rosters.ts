/** @module 책임: 고른 공고(최대 12건)의 명단을 한 번에 읽는 공개 operation(`listAuctionRosters`)을 검증된 transport로 조회한다. */
import {
  auctionRostersV1Operations,
  type AuctionRostersV1Response
} from '@eatbid/contracts/api/v1/auctions';

import type { ContractRequest } from '../_transport/request-contract';

export interface AuctionRostersInput {
  readonly ids: readonly string[];
  readonly signal?: AbortSignal;
}

/** 없는 공고와 명단이 아직인 공고는 공고마다 상태로 온다. 예상된 실패가 없어 그 밖의 실패는 던진다. */
export async function listAuctionRostersWith(
  request: ContractRequest,
  { ids, signal }: AuctionRostersInput
): Promise<AuctionRostersV1Response> {
  const operation = auctionRostersV1Operations.listAuctionRosters;
  return await request({ operation, path: undefined, query: { ids: [...ids] }, signal });
}
