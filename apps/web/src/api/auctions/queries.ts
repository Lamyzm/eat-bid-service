/** @module 책임: 공고 resource와 열린 공고 목록의 query key 계층과 AbortSignal 전달 queryOptions를 함께 소유한다. */
import { queryOptions, skipToken } from '@tanstack/react-query';
import { auctionV1Operations } from '@eatbid/contracts/api/v1/auctions';

import type { ContractRequest } from '../_transport/request-contract';
import { getAuctionWith } from './get-auction';
import { getAuctionRosterWithDraw } from './get-auction-roster';
import { listAuctionRostersWith } from './list-auction-rosters';
import {
  listOpenAuctionsWith,
  openAuctionListQuery,
  type OpenAuctionListInput
} from './list-open-auctions';

export const auctionQueryKeys = {
  all: () => ['auctions'] as const,
  details: () => [...auctionQueryKeys.all(), 'detail'] as const,
  detail: (auctionId: string) => [...auctionQueryKeys.details(), auctionId] as const,
  rosters: (ids: readonly string[]) => [...auctionQueryKeys.all(), 'rosters', ids] as const,
  rosterWithDraw: (auctionId: string) =>
    [...auctionQueryKeys.all(), 'roster-with-draw', auctionId] as const,
  openLists: () => [...auctionQueryKeys.all(), 'open'] as const,
  // 정규화된 query(기본값 포함)를 key에 담아야 같은 필터를 다르게 적은 두 호출이 같은 cache 항목을 본다.
  openList: (query: ReturnType<typeof auctionV1Operations.listOpen.querySchema.parse> | null) =>
    [...auctionQueryKeys.openLists(), query] as const
};

export function createAuctionQueries(request: ContractRequest) {
  return {
    all: auctionQueryKeys.all,
    details: auctionQueryKeys.details,
    /** 공고 여럿의 명단이다. 개찰이 끝난 명단은 바뀌지 않는다. */
    rosters(ids: readonly string[]) {
      return queryOptions({
        queryKey: auctionQueryKeys.rosters(ids),
        queryFn: ({ signal }) => listAuctionRostersWith(request, { ids, signal })
      });
    },
    /** 공고 하나의 명단과 예비가격 추첨이다. 개찰이 끝난 공고의 자료는 바뀌지 않는다. */
    rosterWithDraw(auctionId: string) {
      return queryOptions({
        queryKey: auctionQueryKeys.rosterWithDraw(auctionId),
        queryFn: ({ signal }) => getAuctionRosterWithDraw(request, { auctionId, signal })
      });
    },
    openLists: auctionQueryKeys.openLists,
    detail(auctionId: string) {
      const path = auctionV1Operations.find.pathSchema.parse({ auctionId });
      return queryOptions({
        queryKey: auctionQueryKeys.detail(path.auctionId),
        queryFn: ({ signal }) => getAuctionWith(request, { auctionId: path.auctionId, signal })
      });
    },
    /** 조건을 만들 수 없으면(null) 읽지 않는다. 조건은 계약으로 검증하므로 빈 자리를 가짜 id로 채우면 화면이 예외로 끝난다. */
    open(input: OpenAuctionListInput | null) {
      const query = input === null ? null : openAuctionListQuery(input);
      return queryOptions({
        queryKey: auctionQueryKeys.openList(query),
        queryFn:
          query === null
            ? skipToken
            : ({ signal }) => listOpenAuctionsWith(request, { ...query, signal })
      });
    }
  };
}
