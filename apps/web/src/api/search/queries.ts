/** @module 책임: 머리 찾기 query key와 같은 검색어를 되돌아 칠 때 다시 묻지 않는 queryOptions를 소유한다(#938). */
import { keepPreviousData, queryOptions } from '@tanstack/react-query';

import { queryFreshness } from '@/shared/lib/time-policy';
import type { ContractRequest } from '../_transport/request-contract';
import { searchHeadWith } from './search-head';

/**
 * 지역 코드·학교·공고번호는 계정과 무관한 공개 사실이라 개인 하위 트리 밖에 둔다. 업체 묶음(`firms`)을 실은 응답은 열쇠 끝을 갈라 공개 응답과
 * 섞이지 않게 한다. 이용권에 따라 `no-pass`로 갈리지만 같은 브라우저에서 이용권이 바뀌는 일은 드물고 머리 찾기 신선도 동안만 남는다.
 */
export const searchQueryKeys = {
  all: () => ['search'] as const,
  head: (q: string, firms = false) =>
    [...searchQueryKeys.all(), 'head', q, firms ? 'firms' : 'public'] as const
};

export function createSearchQueries(request: ContractRequest) {
  return {
    /**
     * 글을 고치는 동안 앞 검색어의 결과를 남긴다(`keepPreviousData`) — 판 높이가 글자마다 비었다 찼다 하며 흔들리지 않게 한다. 남은 줄은
     * 실제로 있는 곳이라 눌러도 엉뚱한 곳으로 가지 않는다.
     */
    head(q: string, firms = false) {
      return queryOptions({
        queryKey: searchQueryKeys.head(q, firms),
        queryFn: ({ signal }) => searchHeadWith(request, { q, firms, signal }),
        staleTime: queryFreshness.headSearch,
        placeholderData: keepPreviousData
      });
    }
  };
}
