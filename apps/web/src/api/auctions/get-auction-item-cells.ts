/** @module 책임: 공고 하나의 칸 요약(같은 참가제한지역·하한율 공고의 품목별 낙찰 값)을 공개 operation과 검증된 transport로 조회한다. */
import { auctionV1Operations, type AuctionItemCellsV1Response } from '@eatbid/contracts/api/v1/auctions';

import type { ContractRequest } from '../_transport/request-contract';
import { mapAuctionResourceError } from './auction-resource-error';

export interface AuctionItemCellsInput {
  readonly auctionId: string;
  /** 고른 참가제한지역 code value id다. 비우면 서버가 공고의 첫 지역을 센다. */
  readonly area?: string;
  readonly signal?: AbortSignal;
}

export async function getAuctionItemCellsWith(
  request: ContractRequest,
  input: AuctionItemCellsInput
): Promise<AuctionItemCellsV1Response> {
  const operation = auctionV1Operations.itemCells;
  const path = operation.pathSchema.parse({ auctionId: input.auctionId });
  const query = operation.querySchema.parse(input.area === undefined ? {} : { area: input.area });
  try {
    return await request({ operation, path, query, signal: input.signal });
  } catch (error) {
    throw mapAuctionResourceError(request, error, path.auctionId);
  }
}
