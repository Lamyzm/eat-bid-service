/**
 * @module 책임: 넣을 공고 펼침판의 개인 조회(보이는 쪽의 값, 최근 넣은 지역)의 query key와 queryOptions를 계정 하위 트리 아래에서 소유한다(#1249).
 */
import { keepPreviousData, queryOptions } from '@tanstack/react-query';

import type { ContractRequest } from '../_transport/request-contract';
import { getMyNoticeValuesWith, listMyRecentBidAreasWith } from './notices';
import { accountQueryKeys, type PrivateWorkspaceScope } from './queries';

/** 개인 하위 트리 아래다 — 계정 전환·로그아웃의 폐기가 그대로 적용된다(ADR 0032 §9). */
const root = (scope: PrivateWorkspaceScope) =>
  [...accountQueryKeys.workspace(scope.principalId, scope.workspaceId), 'notices'] as const;

export const myNoticeQueryKeys = {
  root,
  /** 이 사업장들로 읽은 값 전체의 앞머리다. */
  valuesOf: (scope: PrivateWorkspaceScope, businessIds: readonly string[]) =>
    [...root(scope), 'values', [...businessIds].toSorted()] as const,
  values: (
    scope: PrivateWorkspaceScope,
    businessIds: readonly string[],
    auctionIds: readonly string[]
  ) => [...root(scope), 'values', [...businessIds].toSorted(), auctionIds] as const,
  recentAreas: (scope: PrivateWorkspaceScope, businessIds: readonly string[]) =>
    [...root(scope), 'recent-areas', [...businessIds].toSorted()] as const
};

export function createMyNoticeQueries(request: ContractRequest) {
  return {
    values(
      scope: PrivateWorkspaceScope,
      businessIds: readonly string[],
      auctionIds: readonly string[]
    ) {
      return queryOptions({
        queryKey: myNoticeQueryKeys.values(scope, businessIds, auctionIds),
        queryFn: ({ signal }) =>
          getMyNoticeValuesWith(request, { businessIds, auctionIds, signal }),
        enabled: auctionIds.length > 0
      });
    },
    recentAreas(scope: PrivateWorkspaceScope, businessIds: readonly string[]) {
      return queryOptions({
        queryKey: myNoticeQueryKeys.recentAreas(scope, businessIds),
        queryFn: ({ signal }) => listMyRecentBidAreasWith(request, { businessIds, signal }),
        placeholderData: keepPreviousData
      });
    }
  };
}
