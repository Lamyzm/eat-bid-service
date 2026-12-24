/**
 * @module 책임: 공고 상세가 서버에서 먼저 읽는 개인 사실 — 사업장마다의 값 칸, 결과, 방식별 값 — 의 읽는 꼴을 정한다. 요청 쿠키를 싣는 transport는 `server.ts`가
 * 넣는다.
 */
import type { MyAuctionBidValuesV1Response } from '@eatbid/contracts/api/v1/me';

import type { ContractRequest } from '../_transport/request-contract';
import {
  getMyAuctionBidValuesWith,
  getMyAuctionOutcomeWith,
  type MyAuctionOutcomeRead
} from './my-auction';
import {
  getMyAuctionModelValuesWith,
  type MyAuctionModelValuesInput,
  type MyAuctionModelValuesRead
} from './my-auction-model-values';

export interface AuctionServerReads {
  /** 공고 하나에 계정의 사업장마다 값 칸이다. 열린 공고가 아니면 `not-open`이다. */
  readonly getMyAuctionBidValuesFromServer: (input: {
    readonly auctionId: string;
  }) => Promise<MyAuctionBidValuesV1Response>;
  /** 공고 하나에 계정의 사업장마다 결과다. 개찰 전·명단 대기도 그 상태로 오고, 없는 공고만 결과 값 `not-found`다. */
  readonly getMyAuctionOutcomeFromServer: (input: {
    readonly auctionId: string;
  }) => Promise<MyAuctionOutcomeRead>;
  /** 이 학교의 지난 공고마다 사업장별 방식 값이다. 다른 계정의 사업장은 `forbidden`이다. */
  readonly getMyAuctionModelValuesFromServer: (
    input: MyAuctionModelValuesInput
  ) => Promise<MyAuctionModelValuesRead>;
}

export function auctionServerReadsWith(request: ContractRequest): AuctionServerReads {
  return {
    getMyAuctionBidValuesFromServer: async (input) =>
      await getMyAuctionBidValuesWith(request, input),
    getMyAuctionOutcomeFromServer: async (input) =>
      await getMyAuctionOutcomeWith(request, { ...input, beforeOpening: true }),
    getMyAuctionModelValuesFromServer: async (input) =>
      await getMyAuctionModelValuesWith(request, input)
  };
}
