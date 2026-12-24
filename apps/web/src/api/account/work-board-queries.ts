/** @module 책임: 계정 사업장의 넣을 공고 목록을 브라우저가 읽는 query key와 queryOptions를 계정 개인 하위 트리 아래에서 소유한다. 공고 상세의 `지역 공고`가 쓴다. */
import { keepPreviousData, queryOptions } from '@tanstack/react-query';

import type { ContractRequest } from '../_transport/request-contract';
import { accountQueryKeys, type PrivateWorkspaceScope } from './queries';
import { getWorkBoardWith, type WorkBoardConditions } from './work-board';

/** key 자리의 조건이다. 순서만 다른 같은 조건이 다른 캐시가 되지 않게 정렬해 싣는다. */
function conditionKey(conditions: WorkBoardConditions) {
  return {
    businessIds: [...conditions.businessIds].toSorted(),
    eligibilityAreaIds: [...conditions.eligibilityAreaIds].toSorted(),
    items: [...conditions.items].toSorted()
  };
}

export function createWorkBoardQueries(request: ContractRequest) {
  return {
    /**
     * key는 개인 하위 트리 아래다 — 계정 전환·로그아웃의 폐기가 그대로 적용되고, 다른 계정이 같은 조건으로 앞 사람의 값 칸을 읽지 못한다(ADR 0032 §9).
     * 조건을 바꾸는 동안 앞 목록을 그대로 둔다.
     */
    board(scope: PrivateWorkspaceScope, conditions: WorkBoardConditions) {
      return queryOptions({
        queryKey: [
          ...accountQueryKeys.workspace(scope.principalId, scope.workspaceId),
          'work-board',
          'rows',
          conditionKey(conditions)
        ] as const,
        queryFn: ({ signal }) => getWorkBoardWith(request, { conditions, signal }),
        placeholderData: keepPreviousData
      });
    }
  };
}
