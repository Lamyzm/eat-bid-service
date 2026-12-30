/** @module 책임: 내 개찰일 목록과 개찰 하루의 내 값의 query key와 queryOptions를 계정 개인 하위 트리 아래에서 소유한다. */
import { keepPreviousData, queryOptions } from '@tanstack/react-query';

import type { ContractRequest } from '../_transport/request-contract';
import { getMyOpeningDayWith, listMyOpeningDaysWith } from './my-opening-days';
import { accountQueryKeys, openingDayPolicy, type PrivateWorkspaceScope } from './queries';

/** 개인 하위 트리 아래다. 계정 전환·로그아웃의 폐기가 그대로 적용된다(ADR 0032 §9). */
export const myOpeningDayQueryKeys = {
  root: (owner: PrivateWorkspaceScope) =>
    [...accountQueryKeys.workspace(owner.principalId, owner.workspaceId), 'opening-days'] as const,
  /** 순서만 다른 같은 사업장 묶음이 다른 캐시가 되지 않게 정렬해 싣는다. */
  list: (owner: PrivateWorkspaceScope, businessIds: readonly string[]) =>
    [...myOpeningDayQueryKeys.root(owner), 'list', [...businessIds].toSorted()] as const,
  day: (owner: PrivateWorkspaceScope, day: string) =>
    [...myOpeningDayQueryKeys.root(owner), 'day', day] as const
};

export function createMyOpeningDayQueries(request: ContractRequest) {
  return {
    /** 사업장을 바꾸는 동안 앞 목록을 둔다. 날짜 화살표와 달력이 잠깐 비었다 돌아오지 않는다. */
    list(owner: PrivateWorkspaceScope, businessIds: readonly string[]) {
      return queryOptions({
        queryKey: myOpeningDayQueryKeys.list(owner, businessIds),
        queryFn: ({ signal }) => listMyOpeningDaysWith(request, { businessIds, signal }),
        placeholderData: keepPreviousData
      });
    },
    day(owner: PrivateWorkspaceScope, day: string) {
      return queryOptions({
        queryKey: myOpeningDayQueryKeys.day(owner, day),
        queryFn: ({ signal }) => getMyOpeningDayWith(request, { day, signal }),
        ...openingDayPolicy
      });
    }
  };
}
