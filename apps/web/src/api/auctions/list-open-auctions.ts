/** @module 책임: 열린 공고 목록 query를 listOpenAuctions operation 계약으로 검증하고 transport 독립 조회를 수행한다. */
import {
  auctionV1Operations,
  type OpenAuctionListQuery,
  type OpenAuctionListV1Response
} from '@eatbid/contracts/api/v1/auctions';

import type { ContractRequest } from '../_transport/request-contract';
import { mapOpenAuctionListError } from './auction-resource-error';

export type OpenAuctionListInput = {
  readonly sido?: string;
  /** 고른 시도 **안의** 시군구다. 시도 없이 보내면 어느 시도 안인지 말하지 않아 서버가 400으로 답한다. */
  readonly sigungu?: readonly string[];
  readonly regionUnknown?: 'include';
  /** 워크스페이스가 확인한 참가제한지역 code value id 목록이다. 비면 필터를 걸지 않는다. */
  readonly eligibilityArea?: readonly string[];
  readonly items?: readonly string[];
  readonly itemUnknown?: 'include';
  /** 제목·기관 이름·공고번호 안의 부분일치 검색어다. 다른 축 안에서만 찾는다. */
  readonly q?: string;
  readonly bidState?: 'none';
  readonly closesWithinHours?: number;
  /** KST 달력일 축 둘이다. 계약이 시간 창과 마감 달력일을 함께 받지 않으므로 호출자가 하나만 넘긴다. */
  readonly closesOn?: string;
  readonly announcedOn?: string;
  readonly baseAmountMin?: string;
  readonly baseAmountMax?: string;
  readonly cursor?: string;
  readonly limit?: number;
  /** 구매기관 id 하나다. 학교 상세의 지금 열린 공고가 그 학교 공고만 받는다(#933). */
  readonly organization?: string;
  /** 넣을 공고 펼침판의 opt-in 거름이다(#1246). 하한율·게시 종류·마감 시(`closesOn`과 함께)·지역 모름 빼기·낱말 찾기(`q`와 함께). */
  readonly floorRate?: '90' | '88';
  readonly changeKind?: 'rebid' | 'amended';
  readonly closesHour?: number;
  readonly eligibilityUnknown?: 'exclude';
  /** 값을 받는 지역의 공고만 읽는다. 지역은 서버가 계정의 자리로 정한다(ADR 0156). 아직 보내는 화면은 없다(#1648). */
  readonly eligibilityScope?: 'mine';
  readonly qMatch?: 'words';
  /** 응답에 덧붙일 것이다. 고를 수 있는 값과 뜻은 계약이 정하고 여기서 따로 적지 않는다. */
  readonly include?: Readonly<OpenAuctionListQuery['include']>;
};

/** 보낼 조건을 계약의 꼴로 고정한다. 요청과 query key가 같은 조건을 말하게 둘이 함께 쓴다. */
export function openAuctionListQuery(input: OpenAuctionListInput) {
  return auctionV1Operations.listOpen.querySchema.parse({
    sido: input.sido,
    sigungu: input.sigungu,
    regionUnknown: input.regionUnknown,
    eligibilityArea: input.eligibilityArea,
    items: input.items,
    itemUnknown: input.itemUnknown,
    q: input.q,
    bidState: input.bidState,
    closesWithinHours: input.closesWithinHours,
    closesOn: input.closesOn,
    announcedOn: input.announcedOn,
    baseAmountMin: input.baseAmountMin,
    baseAmountMax: input.baseAmountMax,
    cursor: input.cursor,
    limit: input.limit,
    organization: input.organization,
    floorRate: input.floorRate,
    changeKind: input.changeKind,
    closesHour: input.closesHour,
    eligibilityUnknown: input.eligibilityUnknown,
    eligibilityScope: input.eligibilityScope,
    qMatch: input.qMatch,
    include: input.include
  });
}

export async function listOpenAuctionsWith(
  request: ContractRequest,
  input: OpenAuctionListInput & { readonly signal?: AbortSignal }
): Promise<OpenAuctionListV1Response> {
  const query = openAuctionListQuery(input);
  try {
    return await request({
      operation: auctionV1Operations.listOpen,
      path: {},
      query,
      signal: input.signal
    });
  } catch (error) {
    throw mapOpenAuctionListError(request, error, { hasCursor: query.cursor !== undefined });
  }
}
