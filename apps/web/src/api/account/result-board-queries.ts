/**
 * @module 책임: 결과 펼침판 조회의 query key와 queryOptions를 계정 개인 하위 트리 아래에서 소유한다. RSC는 같은 key로 접은 칸 여섯의 첫 읽기를
 * 넘기고, 브라우저는 기간·사업장·거름을 바꾸거나 칸을 펼칠 때 같은 key로 읽는다(#1180).
 */
import { hashKey, infiniteQueryOptions, queryOptions, type QueryKey } from '@tanstack/react-query';

import type { ContractRequest } from '../_transport/request-contract';
import { accountQueryKeys, type PrivateWorkspaceScope } from './queries';
import {
  getResultAuctionsByIdWith,
  getResultMethodsWith,
  getResultPeriodsWith,
  getResultWinnersWith,
  listResultAuctionsWith,
  type ResultAuctionFilter,
  type ResultMethodsDetail,
  type ResultPeriodsDetail,
  type ResultScope
} from './result-board';

/** 순서만 다른 같은 사업장 묶음이 다른 캐시가 되지 않게 정렬해 싣는다. */
function scopeKey({ businessIds, fromMonth, throughMonth }: ResultScope) {
  return [[...businessIds].toSorted(), fromMonth, throughMonth] as const;
}

/** 개인 하위 트리 아래다 — 계정 전환·로그아웃의 폐기가 그대로 적용된다(ADR 0032 §9). */
export const resultBoardQueryKeys = {
  root: (owner: PrivateWorkspaceScope) =>
    [...accountQueryKeys.workspace(owner.principalId, owner.workspaceId), 'result-board'] as const,
  periods: (owner: PrivateWorkspaceScope, scope: ResultScope, detail: ResultPeriodsDetail) =>
    [...resultBoardQueryKeys.root(owner), 'periods', detail, ...scopeKey(scope)] as const,
  methods: (owner: PrivateWorkspaceScope, scope: ResultScope, detail: ResultMethodsDetail) =>
    [...resultBoardQueryKeys.root(owner), 'methods', detail, ...scopeKey(scope)] as const,
  winners: (owner: PrivateWorkspaceScope, scope: ResultScope, winnerId: string | null) =>
    [...resultBoardQueryKeys.root(owner), 'winners', ...scopeKey(scope), winnerId] as const,
  auctions: (
    owner: PrivateWorkspaceScope,
    scope: ResultScope,
    { filter, q, counts }: ResultAuctionList
  ) =>
    [
      ...resultBoardQueryKeys.root(owner),
      'auctions',
      ...scopeKey(scope),
      filter,
      q.trim(),
      counts
    ] as const,
  byId: (owner: PrivateWorkspaceScope, scope: ResultScope, ids: readonly string[]) =>
    [...resultBoardQueryKeys.root(owner), 'by-id', ...scopeKey(scope), ids] as const
};

export interface ResultAuctionList {
  readonly filter: ResultAuctionFilter;
  readonly q: string;
  readonly counts: boolean;
}

/**
 * 거름·찾기·고른 업체만 바꾸는 동안 앞 목록을 그대로 둔다. 기간이나 사업장이 바뀌면 두지 않는다 — 제목은 곧바로 새 기간을 말하므로 앞 기간의 숫자가
 * 남으면 틀린 말이 된다. 범위 뒤에 조건이 붙는 key(`winners`·`auctions`)에만 쓴다.
 */
function keepWithinScope(queryKey: QueryKey, owner: PrivateWorkspaceScope, scope: ResultScope) {
  const length = resultBoardQueryKeys.root(owner).length + 1 + scopeKey(scope).length;
  const scopeOf = (key: QueryKey) => hashKey(key.slice(0, length));
  return <Data>(previous: Data | undefined, query: { readonly queryKey: QueryKey } | undefined) =>
    query !== undefined && scopeOf(query.queryKey) === scopeOf(queryKey) ? previous : undefined;
}

export function createResultBoardQueries(request: ContractRequest) {
  return {
    periods(owner: PrivateWorkspaceScope, scope: ResultScope, detail: ResultPeriodsDetail) {
      return queryOptions({
        queryKey: resultBoardQueryKeys.periods(owner, scope, detail),
        queryFn: ({ signal }) => getResultPeriodsWith(request, { scope, detail, signal })
      });
    },
    methods(owner: PrivateWorkspaceScope, scope: ResultScope, detail: ResultMethodsDetail) {
      return queryOptions({
        queryKey: resultBoardQueryKeys.methods(owner, scope, detail),
        queryFn: ({ signal }) => getResultMethodsWith(request, { scope, detail, signal })
      });
    },
    winners(owner: PrivateWorkspaceScope, scope: ResultScope, winnerId: string | null) {
      const queryKey = resultBoardQueryKeys.winners(owner, scope, winnerId);
      return queryOptions({
        queryKey,
        queryFn: ({ signal }) => getResultWinnersWith(request, { scope, winnerId, signal }),
        placeholderData: keepWithinScope(queryKey, owner, scope)
      });
    },
    auctions(owner: PrivateWorkspaceScope, scope: ResultScope, list: ResultAuctionList) {
      const queryKey = resultBoardQueryKeys.auctions(owner, scope, list);
      return infiniteQueryOptions({
        queryKey,
        queryFn: ({ pageParam, signal }) =>
          listResultAuctionsWith(request, { scope, page: { ...list, cursor: pageParam }, signal }),
        initialPageParam: null as string | null,
        getNextPageParam: (last) => (last.kind === 'auctions' ? last.response.nextCursor : null),
        placeholderData: keepWithinScope(queryKey, owner, scope)
      });
    },
    byId(owner: PrivateWorkspaceScope, scope: ResultScope, ids: readonly string[]) {
      return queryOptions({
        queryKey: resultBoardQueryKeys.byId(owner, scope, ids),
        queryFn: ({ signal }) => getResultAuctionsByIdWith(request, { scope, ids, signal })
      });
    }
  };
}
