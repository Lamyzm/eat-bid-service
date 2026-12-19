/**
 * @module 책임: 결과 화면 읽기(장부 쪽·바뀐 줄·다시 읽기·내 지역 다른 공고 쪽)의 query key와 queryOptions를 계정 개인 하위 트리 아래에서
 * 소유한다. RSC는 같은 key로 첫 쪽을 넘기고(`HydrationBoundary`), 브라우저는 조건을 바꾸거나 다음 쪽을 펼칠 때 같은 key로 읽는다.
 */
import { infiniteQueryOptions, keepPreviousData, queryOptions } from '@tanstack/react-query';

import type { ContractRequest } from '../_transport/request-contract';
import {
  getMyLedgerWith,
  listMyAreaAwardsWith,
  listMyLedgerArrivalsWith,
  type MyLedgerConditions
} from './my-results';
import { accountQueryKeys, type PrivateWorkspaceScope } from './queries';

/**
 * key 자리의 조건이다. 순서만 다른 같은 사업장 묶음이 다른 캐시가 되지 않게 정렬해 싣는다. `before-opening`은 서버에 결과 조건으로 가지
 * 않는 화면 값이라 전체(null)와 같은 key다 — 칩을 바꿀 때 같은 응답을 다시 읽지 않는다.
 */
function conditionKey(conditions: MyLedgerConditions) {
  return {
    month: conditions.month,
    businessIds: [...conditions.businessIds].toSorted(),
    result: conditions.result === 'before-opening' ? null : conditions.result
  };
}

/** 개인 하위 트리 아래다 — 계정 전환·로그아웃의 폐기가 그대로 적용된다(ADR 0032 §9). */
export const myResultsQueryKeys = {
  root: (scope: PrivateWorkspaceScope) =>
    [...accountQueryKeys.workspace(scope.principalId, scope.workspaceId), 'results'] as const,
  ledger: (scope: PrivateWorkspaceScope, conditions: MyLedgerConditions) =>
    [...myResultsQueryKeys.root(scope), 'ledger', conditionKey(conditions)] as const,
  arrivals: (scope: PrivateWorkspaceScope, conditions: MyLedgerConditions, since: string) =>
    [...myResultsQueryKeys.root(scope), 'arrivals', conditionKey(conditions), since] as const,
  reread: (scope: PrivateWorkspaceScope, conditions: MyLedgerConditions, ids: readonly string[]) =>
    [...myResultsQueryKeys.root(scope), 'reread', conditionKey(conditions), [...ids]] as const,
  awards: (scope: PrivateWorkspaceScope, businessIds: readonly string[]) =>
    [...myResultsQueryKeys.root(scope), 'awards', [...businessIds].toSorted()] as const
};

export function createMyResultsQueries(request: ContractRequest) {
  return {
    /** 장부를 쪽으로 펼친다. 조건을 바꾸는 동안 앞 목록을 그대로 둔다 — 빈 판으로 깜빡이면 아래 줄이 통째로 밀린다. */
    ledger(scope: PrivateWorkspaceScope, conditions: MyLedgerConditions) {
      return infiniteQueryOptions({
        queryKey: myResultsQueryKeys.ledger(scope, conditions),
        queryFn: ({ pageParam, signal }) =>
          getMyLedgerWith(request, {
            conditions,
            ...(pageParam === null ? {} : { cursor: pageParam }),
            signal
          }),
        initialPageParam: null as string | null,
        getNextPageParam: (last) => (last.kind === 'ledger' ? last.response.nextCursor : null),
        placeholderData: keepPreviousData
      });
    },
    arrivals(scope: PrivateWorkspaceScope, conditions: MyLedgerConditions, since: string) {
      return queryOptions({
        queryKey: myResultsQueryKeys.arrivals(scope, conditions, since),
        queryFn: ({ signal }) =>
          listMyLedgerArrivalsWith(request, { conditions, sinceBuildId: since, signal })
      });
    },
    /** 바뀐 줄의 몸이다. 결과 조건 밖이 된 줄은 서버가 말없이 뺀다. */
    reread(scope: PrivateWorkspaceScope, conditions: MyLedgerConditions, ids: readonly string[]) {
      return queryOptions({
        queryKey: myResultsQueryKeys.reread(scope, conditions, ids),
        queryFn: ({ signal }) => getMyLedgerWith(request, { conditions, ids, signal })
      });
    },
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
