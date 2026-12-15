/**
 * @module 책임: 공고 하나의 내 결과 읽기(`getMyAuctionOutcome`)의 query key와 queryOptions를 계정 개인 하위 트리 아래에서 소유한다.
 * RSC가 같은 key로 첫 답을 넘기고, 브라우저는 명단 대기인 동안만 같은 key로 다시 읽어 명단이 들어온 순간을 안다.
 */
import { queryOptions } from '@tanstack/react-query';

import type { ContractRequest } from '../_transport/request-contract';
import { getMyAuctionOutcomeWith } from './my-auction';
import { accountQueryKeys, auctionOutcomeWatchPolicy, type PrivateWorkspaceScope } from './queries';

/** 개인 하위 트리 아래다 — 계정 전환·로그아웃의 폐기가 그대로 적용된다(ADR 0032 §9). */
export const myAuctionQueryKeys = {
  outcome: (scope: PrivateWorkspaceScope, auctionId: string) =>
    [
      ...accountQueryKeys.workspace(scope.principalId, scope.workspaceId),
      'auction-outcome',
      auctionId
    ] as const
};

export function createMyAuctionQueries(request: ContractRequest) {
  /** 읽기와 key만 묶는다. 다시 읽는 주기는 아래 `outcomeWatch`가 따로 가진다. */
  function outcome(scope: PrivateWorkspaceScope, auctionId: string) {
    return queryOptions({
      queryKey: myAuctionQueryKeys.outcome(scope, auctionId),
      queryFn: ({ signal }) => getMyAuctionOutcomeWith(request, { auctionId, signal })
    });
  }
  return {
    outcome,
    /** 명단 대기 화면의 읽기다. 명단이 들어오면 부르는 화면이 서버 화면으로 바뀌어 이 읽기가 멈춘다. */
    outcomeWatch(scope: PrivateWorkspaceScope, auctionId: string) {
      return queryOptions({
        ...outcome(scope, auctionId),
        ...auctionOutcomeWatchPolicy
      });
    }
  };
}
