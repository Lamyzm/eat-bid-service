/**
 * @module 책임: 홈 펼침판 조회의 query key와 queryOptions를 계정 개인 하위 트리 아래에서 소유한다. RSC는 같은 key로 기본 칸의 첫 읽기를
 * 넘기고(`HydrationBoundary`), 브라우저는 사업장을 바꾸거나 칸을 펼칠 때 같은 key로 읽는다(#1179).
 */
import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
  skipToken
} from '@tanstack/react-query';
import type { ValueMethod } from '@eatbid/contracts/api/v1/me';

import type { ContractRequest } from '../_transport/request-contract';
import {
  getMyHomeWith,
  getMyResultDayWith,
  getMyResultMonthWith,
  getMyValueMethodWinsWith,
  getMyWinnerRankingWith
} from './home';
import { accountQueryKeys, type PrivateWorkspaceScope } from './queries';

/** 순서만 다른 같은 사업장 묶음이 다른 캐시가 되지 않게 정렬해 싣는다. */
function sorted(businessIds: readonly string[]): readonly string[] {
  return [...businessIds].toSorted();
}

/** 개인 하위 트리 아래다 — 계정 전환·로그아웃의 폐기가 그대로 적용된다(ADR 0032 §9). */
export const myHomeQueryKeys = {
  root: (scope: PrivateWorkspaceScope) =>
    [...accountQueryKeys.workspace(scope.principalId, scope.workspaceId), 'home'] as const,
  home: (scope: PrivateWorkspaceScope, businessIds: readonly string[]) =>
    [...myHomeQueryKeys.root(scope), 'summary', sorted(businessIds)] as const,
  ranking: (scope: PrivateWorkspaceScope, businessIds: readonly string[], cumulative: boolean) =>
    [...myHomeQueryKeys.root(scope), 'ranking', sorted(businessIds), cumulative] as const,
  /** @param month null이면 최근 1년이다. */
  methods: (
    scope: PrivateWorkspaceScope,
    businessIds: readonly string[],
    method: ValueMethod,
    month: string | null = null
  ) =>
    [
      ...myHomeQueryKeys.root(scope),
      'methods',
      sorted(businessIds),
      method,
      ...(month === null ? [] : [month])
    ] as const,
  month: (scope: PrivateWorkspaceScope, businessIds: readonly string[], month: string) =>
    [...myHomeQueryKeys.root(scope), 'month', sorted(businessIds), month] as const,
  day: (scope: PrivateWorkspaceScope, businessIds: readonly string[], day: string) =>
    [...myHomeQueryKeys.root(scope), 'day', sorted(businessIds), day] as const,
  /** 이 브라우저가 새 결과를 확인했다고 저장한 시각이다. 서버에서 읽지 않으므로 홈을 다시 읽을 때(`root`) 함께 무효가 되지 않게 옆에 둔다. */
  seen: (scope: PrivateWorkspaceScope) =>
    [...accountQueryKeys.workspace(scope.principalId, scope.workspaceId), 'home-seen'] as const
};

/** 서버에서 읽지 않는다. 확인 저장이 끝날 때만 적히고, 홈을 떠나 버려져도 그때는 홈 응답이 저장한 시각을 준다. */
export function myResultsSeenHere(scope: PrivateWorkspaceScope) {
  return queryOptions<string>({ queryKey: myHomeQueryKeys.seen(scope), queryFn: skipToken });
}

export function createMyHomeQueries(request: ContractRequest) {
  return {
    /** 사업장을 바꾸는 동안 앞 숫자를 그대로 둔다 — 칸이 비었다 차면 화면 여섯 곳이 함께 깜빡인다. */
    home(scope: PrivateWorkspaceScope, businessIds: readonly string[]) {
      return queryOptions({
        queryKey: myHomeQueryKeys.home(scope, businessIds),
        queryFn: ({ signal }) => getMyHomeWith(request, { businessIds, signal }),
        placeholderData: keepPreviousData
      });
    },
    ranking(scope: PrivateWorkspaceScope, businessIds: readonly string[], cumulative: boolean) {
      return queryOptions({
        queryKey: myHomeQueryKeys.ranking(scope, businessIds, cumulative),
        queryFn: ({ signal }) =>
          getMyWinnerRankingWith(request, { businessIds, cumulative, signal }),
        placeholderData: keepPreviousData
      });
    },
    /** 넣을 공고와 홈의 기본은 최근 1년이다. 홈에서 달을 고르면 그달의 목록을 따로 읽는다(#1508). */
    methods(
      scope: PrivateWorkspaceScope,
      businessIds: readonly string[],
      method: ValueMethod,
      month: string | null = null
    ) {
      return infiniteQueryOptions({
        queryKey: myHomeQueryKeys.methods(scope, businessIds, method, month),
        queryFn: ({ pageParam, signal }) =>
          getMyValueMethodWinsWith(request, {
            businessIds,
            missedMethod: method,
            month,
            ...(pageParam === null ? {} : { cursor: pageParam }),
            signal
          }),
        initialPageParam: null as string | null,
        getNextPageParam: (last) =>
          last.kind === 'methods' ? (last.response.missed?.nextCursor ?? null) : null,
        placeholderData: keepPreviousData
      });
    },
    month(scope: PrivateWorkspaceScope, businessIds: readonly string[], month: string) {
      return queryOptions({
        queryKey: myHomeQueryKeys.month(scope, businessIds, month),
        queryFn: ({ signal }) => getMyResultMonthWith(request, { businessIds, month, signal })
      });
    },
    day(scope: PrivateWorkspaceScope, businessIds: readonly string[], day: string) {
      return queryOptions({
        queryKey: myHomeQueryKeys.day(scope, businessIds, day),
        queryFn: ({ signal }) => getMyResultDayWith(request, { businessIds, day, signal })
      });
    }
  };
}
