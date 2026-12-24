/**
 * @module 책임: `내 지역 최근 낙찰` 쪽 읽기의 query key와 queryOptions를 계정 개인 하위 트리 아래에서 소유한다. RSC는 같은 key로 첫 쪽을
 * 넘기고(`HydrationBoundary`), 브라우저는 사업장을 바꾸거나 다음 쪽을 펼칠 때 같은 key로 읽는다.
 */
import { infiniteQueryOptions, keepPreviousData } from '@tanstack/react-query';

import type { ContractRequest } from '../_transport/request-contract';
import { listMyAreaAwardsWith } from './my-results';
import { accountQueryKeys, type PrivateWorkspaceScope } from './queries';

/** 개인 하위 트리 아래다 — 계정 전환·로그아웃의 폐기가 그대로 적용된다(ADR 0032 §9). */
export const myResultsQueryKeys = {
  root: (scope: PrivateWorkspaceScope) =>
    [...accountQueryKeys.workspace(scope.principalId, scope.workspaceId), 'results'] as const,
  awards: (scope: PrivateWorkspaceScope, businessIds: readonly string[]) =>
    [...myResultsQueryKeys.root(scope), 'awards', [...businessIds].toSorted()] as const
};

export function createMyResultsQueries(request: ContractRequest) {
  return {
    /** 사업장을 바꾸는 동안 앞 목록을 그대로 둔다 — 빈 판으로 깜빡이면 아래 줄이 통째로 밀린다. */
    awards(scope: PrivateWorkspaceScope, businessIds: readonly string[]) {
      return infiniteQueryOptions({
        queryKey: myResultsQueryKeys.awards(scope, businessIds),
        queryFn: ({ pageParam, signal }) =>
          listMyAreaAwardsWith(request, {
            businessIds,
            ...(pageParam === null ? {} : { cursor: pageParam }),
            signal
          }),
        initialPageParam: null as string | null,
        getNextPageParam: (last) => (last.kind === 'awards' ? last.response.nextCursor : null),
        placeholderData: keepPreviousData
      });
    }
  };
}
