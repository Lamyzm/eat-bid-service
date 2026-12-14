/**
 * @module 책임: 넣을 공고 세 읽기(조건 목록·조건 건수·바뀐 줄)의 query key와 queryOptions를 계정 개인 하위 트리 아래에서 소유한다.
 * RSC는 같은 key로 첫 목록을 넘기고(`HydrationBoundary`), 브라우저는 조건을 바꿀 때 같은 key로 다시 읽는다.
 */
import { keepPreviousData, queryOptions } from '@tanstack/react-query';

import type { ContractRequest } from '../_transport/request-contract';
import { accountQueryKeys, type PrivateWorkspaceScope } from './queries';
import {
  getWorkBoardWith,
  getWorkFacetsWith,
  listWorkArrivalsWith,
  type WorkBoardConditions
} from './work-board';

/** key 자리의 조건이다. 순서만 다른 같은 조건이 다른 캐시가 되지 않게 정렬해 싣는다. */
function conditionKey(conditions: WorkBoardConditions) {
  return {
    businessIds: [...conditions.businessIds].toSorted(),
    eligibilityAreaIds: [...conditions.eligibilityAreaIds].toSorted(),
    items: [...conditions.items].toSorted()
  };
}

/**
 * 개인 하위 트리 아래다 — 계정 전환·로그아웃의 폐기가 그대로 적용되고, 다른 계정이 같은 조건으로 앞 사람의 값 칸을 읽지 못한다(ADR 0032 §9).
 */
export const workBoardQueryKeys = {
  root: (scope: PrivateWorkspaceScope) =>
    [...accountQueryKeys.workspace(scope.principalId, scope.workspaceId), 'work-board'] as const,
  board: (scope: PrivateWorkspaceScope, conditions: WorkBoardConditions) =>
    [...workBoardQueryKeys.root(scope), 'rows', conditionKey(conditions)] as const,
  facets: (scope: PrivateWorkspaceScope, conditions: WorkBoardConditions) =>
    [...workBoardQueryKeys.root(scope), 'facets', conditionKey(conditions)] as const,
  arrivals: (scope: PrivateWorkspaceScope, sinceBuildId: string) =>
    [...workBoardQueryKeys.root(scope), 'arrivals', sinceBuildId] as const,
  reread: (scope: PrivateWorkspaceScope, conditions: WorkBoardConditions, ids: readonly string[]) =>
    [...workBoardQueryKeys.root(scope), 'reread', conditionKey(conditions), [...ids]] as const
};

export function createWorkBoardQueries(request: ContractRequest) {
  return {
    /** 조건을 바꾸는 동안 앞 목록을 그대로 둔다 — 빈 판으로 깜빡이면 아래 줄이 통째로 밀린다. */
    board(scope: PrivateWorkspaceScope, conditions: WorkBoardConditions) {
      return queryOptions({
        queryKey: workBoardQueryKeys.board(scope, conditions),
        queryFn: ({ signal }) => getWorkBoardWith(request, { conditions, signal }),
        placeholderData: keepPreviousData
      });
    },
    facets(scope: PrivateWorkspaceScope, conditions: WorkBoardConditions) {
      return queryOptions({
        queryKey: workBoardQueryKeys.facets(scope, conditions),
        queryFn: ({ signal }) => getWorkFacetsWith(request, { conditions, signal }),
        placeholderData: keepPreviousData
      });
    },
    arrivals(scope: PrivateWorkspaceScope, sinceBuildId: string) {
      return queryOptions({
        queryKey: workBoardQueryKeys.arrivals(scope, sinceBuildId),
        queryFn: ({ signal }) => listWorkArrivalsWith(request, { sinceBuildId, signal })
      });
    },
    /** 바뀐 줄의 몸과 값 칸이다. 조건 밖이 된 id는 서버가 말없이 뺀다. */
    reread(scope: PrivateWorkspaceScope, conditions: WorkBoardConditions, ids: readonly string[]) {
      return queryOptions({
        queryKey: workBoardQueryKeys.reread(scope, conditions, ids),
        queryFn: ({ signal }) => getWorkBoardWith(request, { conditions, ids, signal })
      });
    }
  };
}
