/** @module 책임: browser consumer가 사용하는 공고 조회·열린 공고 목록 조회와 TanStack Query 공개 표면을 제공한다. */
import type {
  AuctionV1Response,
  OpenAuctionListV1Response
} from '@eatbid/contracts/api/v1/auctions';

import { browserRequest } from '../_transport/browser-request';
import { getAuctionWith } from './get-auction';
import { listOpenAuctionsWith, type OpenAuctionListInput } from './list-open-auctions';
import { createNoticeQueries } from './notice-queries';
import { createAuctionQueries } from './queries';

export type {
  AuctionRosterV1Response,
  AuctionV1Response,
  OpenAuction,
  OpenAuctionListV1Response
} from '@eatbid/contracts/api/v1/auctions';
export type { OpenAuctionListInput } from './list-open-auctions';
export { noticeQueryKeys } from './notice-queries';
export type { NoticeListInput, NoticeSummaryInput } from './notice-queries';
export type { OpenAuctionSummaryV1Response } from '@eatbid/contracts/api/v1/auctions';

export function getAuction(input: {
  readonly auctionId: string;
  readonly signal?: AbortSignal;
}): Promise<AuctionV1Response> {
  return getAuctionWith(browserRequest, input);
}

export function listOpenAuctions(
  input: OpenAuctionListInput & { readonly signal?: AbortSignal }
): Promise<OpenAuctionListV1Response> {
  return listOpenAuctionsWith(browserRequest, input);
}

export const auctionQueries = createAuctionQueries(browserRequest);

/** 넣을 공고 펼침판의 목록과 칸마다의 건수다. */
export const noticeQueries = createNoticeQueries(browserRequest);
