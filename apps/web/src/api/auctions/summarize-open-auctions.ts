/** @module 책임: 열린 공고 요약 query를 summarizeOpen operation 계약으로 검증하고 transport 독립 조회를 수행한다. */
import {
  auctionV1Operations,
  type OpenAuctionSummaryV1Response
} from '@eatbid/contracts/api/v1/auctions';

import type { ContractRequest } from '../_transport/request-contract';

/**
 * 목록 입력과 필터 atom을 공유하되 `cursor`·`limit`이 없다. 요약은 페이지가 아니라 조건을 만족하는
 * 전체를 세므로 목록 입력을 그대로 넘기면 cursor가 세는 범위를 조용히 바꾼다.
 */
export type OpenAuctionSummaryInput = {
  readonly sido?: string;
  readonly sigungu?: readonly string[];
  readonly regionUnknown?: 'include';
  readonly eligibilityArea?: readonly string[];
  readonly items?: readonly string[];
  readonly itemUnknown?: 'include';
  /** 목록과 같은 검색어다. 요약이 안 받으면 검색 중에 탭·달력·배지가 표와 다른 집합을 센다. */
  readonly q?: string;
  readonly baseAmountMin?: string;
  readonly baseAmountMax?: string;
  readonly calendarFrom: string;
  readonly calendarTo: string;
  /** 넣을 공고 펼침판의 거름이다(#1246). 목록과 같은 값을 보내야 수와 줄이 같은 집합을 말한다. */
  readonly floorRate?: '90' | '88';
  readonly changeKind?: 'rebid' | 'amended';
  readonly closesOn?: string;
  readonly closesHour?: number;
  readonly announcedOn?: string;
  readonly eligibilityUnknown?: 'exclude';
  /** 값을 받는 지역의 공고만 센다. 목록과 같은 값을 보낸다. 아직 보내는 화면은 없다(#1648). */
  readonly eligibilityScope?: 'mine';
  readonly qMatch?: 'words';
  /** `facets`는 칸마다 그 칸의 거름만 빼고 센 수다. 아래 둘은 `facets`와 함께만 보낸다. */
  readonly include?: readonly ('facets' | 'area-with-sido')[];
  readonly facetDay?: string;
  readonly facetAreas?: readonly string[];
};

export async function summarizeOpenAuctionsWith(
  request: ContractRequest,
  input: OpenAuctionSummaryInput & { readonly signal?: AbortSignal }
): Promise<OpenAuctionSummaryV1Response> {
  const query = auctionV1Operations.summarizeOpen.querySchema.parse({
    sido: input.sido,
    sigungu: input.sigungu,
    regionUnknown: input.regionUnknown,
    eligibilityArea: input.eligibilityArea,
    items: input.items,
    itemUnknown: input.itemUnknown,
    q: input.q,
    baseAmountMin: input.baseAmountMin,
    baseAmountMax: input.baseAmountMax,
    calendarFrom: input.calendarFrom,
    calendarTo: input.calendarTo,
    floorRate: input.floorRate,
    changeKind: input.changeKind,
    closesOn: input.closesOn,
    closesHour: input.closesHour,
    announcedOn: input.announcedOn,
    eligibilityUnknown: input.eligibilityUnknown,
    eligibilityScope: input.eligibilityScope,
    qMatch: input.qMatch,
    include: input.include,
    facetDay: input.facetDay,
    facetAreas: input.facetAreas
  });
  return await request({
    operation: auctionV1Operations.summarizeOpen,
    path: {},
    query,
    signal: input.signal
  });
}
