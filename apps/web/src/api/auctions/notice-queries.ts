/**
 * @module 책임: 마감 전 공고를 읽는 공개 조회 — 고른 조건의 공고 줄(100건씩 이어 읽기), 칸마다의 건수, 하루의 건수 — 의 query key와 queryOptions를 소유한다.
 * RSC가 같은 key로 첫 읽기를 넘긴다(#1249).
 */
import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
  skipToken
} from '@tanstack/react-query';

import type { ContractRequest } from '../_transport/request-contract';
import { listOpenAuctionsWith, type OpenAuctionListInput } from './list-open-auctions';
import { summarizeOpenAuctionsWith, type OpenAuctionSummaryInput } from './summarize-open-auctions';

export type NoticeListInput = Omit<OpenAuctionListInput, 'cursor' | 'limit' | 'include'>;
export type NoticeSummaryInput = Omit<OpenAuctionSummaryInput, 'include'>;

/** 한 쪽의 줄 수다. 보이는 쪽의 값을 한 번에 묻는 조회(`getMyNoticeValues`)의 상한과 같다. */
export const NOTICE_PAGE_SIZE = 100;

/** 목록과 요약의 key는 부르는 쪽이 만든 조건 그대로다. 같은 조건을 다른 차례로 적지 않게 조건은 화면의 한 함수가 만든다. */
export const noticeQueryKeys = {
  root: () => ['auctions', 'notices'] as const,
  list: (input: NoticeListInput) => ['auctions', 'notices', 'list', input] as const,
  summary: (input: NoticeSummaryInput) => ['auctions', 'notices', 'summary', input] as const,
  /** 홈이 읽는 하루의 요약이다. 묻는 칸이 달라 넣을 공고의 요약과 자리를 나눈다. */
  day: (input: NoticeSummaryInput | null) => ['auctions', 'notices', 'day', input] as const
};

/** 시군구 단추에는 그 시도의 `전체` 제한까지 함께 켠 수가 필요하다. RSC와 브라우저가 같은 것을 묻는다. */
export const NOTICE_SUMMARY_INCLUDE = ['facets' as const, 'area-with-sido' as const];
/** 홈의 하루는 칸마다의 수만 있으면 된다. */
export const NOTICE_DAY_INCLUDE = ['facets' as const];

/** 첫 쪽과 다음 쪽이 같은 크기와 같은 칸(개찰 예정 시각)을 묻는다. */
export function noticePageInput(input: NoticeListInput, cursor: string | null) {
  return {
    ...input,
    include: ['opens-at' as const],
    limit: NOTICE_PAGE_SIZE,
    ...(cursor === null ? {} : { cursor })
  };
}

export function createNoticeQueries(request: ContractRequest) {
  return {
    /** 조건을 바꾸는 동안 앞 줄을 남기지 않는다. 옛 조건의 공고가 새 조건의 목록처럼 읽힌다(#1307). */
    list(input: NoticeListInput) {
      return infiniteQueryOptions({
        queryKey: noticeQueryKeys.list(input),
        queryFn: ({ pageParam, signal }) =>
          listOpenAuctionsWith(request, { ...noticePageInput(input, pageParam), signal }),
        initialPageParam: null as string | null,
        getNextPageParam: (last) => last.nextCursor
      });
    },
    /** 숫자는 새 답이 올 때까지 앞 것을 흐리게 둔다. 칸이 비었다 차면 옆 칸 넷이 함께 깜빡인다. */
    summary(input: NoticeSummaryInput) {
      return queryOptions({
        queryKey: noticeQueryKeys.summary(input),
        queryFn: ({ signal }) =>
          summarizeOpenAuctionsWith(request, { ...input, include: NOTICE_SUMMARY_INCLUDE, signal }),
        placeholderData: keepPreviousData
      });
    },
    /** 물을 날을 아직 모르면 null이고, 그때는 부르지 않는다. */
    day(input: NoticeSummaryInput | null) {
      return queryOptions({
        queryKey: noticeQueryKeys.day(input),
        queryFn:
          input === null
            ? skipToken
            : ({ signal }) =>
                summarizeOpenAuctionsWith(request, {
                  ...input,
                  include: NOTICE_DAY_INCLUDE,
                  signal
                })
      });
    }
  };
}
