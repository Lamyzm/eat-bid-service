/** @module 책임: 공고 하나의 명단을 예비가격 추첨과 함께(`include=draw`) 공개 operation과 검증된 transport로 조회한다. 다시 보기의 재료다. */
import {
  auctionV1Operations,
  type AuctionRosterV1Response
} from '@eatbid/contracts/api/v1/auctions';

import type { ContractRequest } from '../_transport/request-contract';
import { mapAuctionResourceError } from './auction-resource-error';

export interface AuctionRosterInput {
  readonly auctionId: string;
  readonly signal?: AbortSignal;
}

export async function getAuctionRosterWithDraw(
  request: ContractRequest,
  { auctionId, signal }: AuctionRosterInput
): Promise<AuctionRosterV1Response> {
  const operation = auctionV1Operations.roster;
  const path = operation.pathSchema.parse({ auctionId });
  const query = operation.querySchema.parse({ include: ['draw'] });
  try {
    return await request({ operation, path, query, signal });
  } catch (error) {
    throw mapAuctionResourceError(request, error, path.auctionId);
  }
}
