/**
 * @module 책임: 마감 전 공고에 덧붙는 개인 조회(보이는 쪽의 값, 값이 있는지, 개찰 전에 넣은 공고, 최근 1년 동안 넣은 지역과 품목)의 query key와 queryOptions를 계정 하위
 * 트리 아래에서 소유한다(#1249).
 */
import { keepPreviousData, queryOptions, type QueryClient } from '@tanstack/react-query';
import type { NoticeValueRowWire } from '@eatbid/contracts/api/v1/me';

import type { ContractRequest } from '../_transport/request-contract';
import {
  getMyNoticeValuesWith,
  listMyEnteredAmountsWith,
  listMyEnteredAuctionsWith,
  listMyNoticeValueStatesWith,
  summarizeMyBidHistoryWith,
  type MyNoticeValuesRead
} from './notices';
import {
  accountQueryKeys,
  returnToWindowPolicy,
  unopenedValuePolicy,
  type PrivateWorkspaceScope
} from './queries';

/** 개인 하위 트리 아래다 — 계정 전환·로그아웃의 폐기가 그대로 적용된다(ADR 0032 §9). */
const root = (scope: PrivateWorkspaceScope) =>
  [...accountQueryKeys.workspace(scope.principalId, scope.workspaceId), 'notices'] as const;

/** 고른 사업장을 글 하나로 적는다. 배열로 두면 query key의 앞머리 견주기가 배열 안까지 들어가 `[]`나 `['1']`이 `['1', '2']`로 읽은 값에도 맞는다. */
const businessKey = (businessIds: readonly string[]) =>
  businessIds.length === 0 ? 'all' : businessIds.toSorted().join(',');

export const myNoticeQueryKeys = {
  root,
  /** 이 사업장들로 읽은 값 전체의 앞머리다. */
  valuesOf: (scope: PrivateWorkspaceScope, businessIds: readonly string[]) =>
    [...root(scope), 'values', businessKey(businessIds)] as const,
  values: (
    scope: PrivateWorkspaceScope,
    businessIds: readonly string[],
    auctionIds: readonly string[]
  ) => [...root(scope), 'values', businessKey(businessIds), auctionIds] as const,
  states: (
    scope: PrivateWorkspaceScope,
    businessIds: readonly string[],
    auctionIds: readonly string[]
  ) => [...root(scope), 'states', businessKey(businessIds), auctionIds] as const,
  entered: (scope: PrivateWorkspaceScope, businessIds: readonly string[]) =>
    [...root(scope), 'entered', businessKey(businessIds)] as const,
  /** 넣은 금액까지 실은 답이다. 묻는 칸이 달라 `entered`와 자리를 나눈다. */
  enteredAmounts: (scope: PrivateWorkspaceScope, businessIds: readonly string[]) =>
    [...root(scope), 'entered-amounts', businessKey(businessIds)] as const,
  bidHistory: (scope: PrivateWorkspaceScope, businessIds: readonly string[]) =>
    [...root(scope), 'bid-history', businessKey(businessIds)] as const
};

/** 이 사업장들로 이미 읽은 값이다. 같은 공고가 여러 번 있으면 나중에 받은 줄이 뒤에 온다. */
export function knownNoticeValues(
  client: QueryClient,
  scope: PrivateWorkspaceScope,
  businessIds: readonly string[]
): readonly NoticeValueRowWire[] {
  return client
    .getQueryCache()
    .findAll({ queryKey: myNoticeQueryKeys.valuesOf(scope, businessIds) })
    .toSorted((left, right) => left.state.dataUpdatedAt - right.state.dataUpdatedAt)
    .flatMap(({ state }) => {
      const read = state.data as MyNoticeValuesRead | undefined;
      return read?.kind === 'values' ? read.response.rows : [];
    });
}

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
        enabled: auctionIds.length > 0,
        ...unopenedValuePolicy
      });
    },
    states(
      scope: PrivateWorkspaceScope,
      businessIds: readonly string[],
      auctionIds: readonly string[]
    ) {
      return queryOptions({
        queryKey: myNoticeQueryKeys.states(scope, businessIds, auctionIds),
        queryFn: ({ signal }) =>
          listMyNoticeValueStatesWith(request, { businessIds, auctionIds, signal }),
        enabled: auctionIds.length > 0
      });
    },
    enteredAmounts(scope: PrivateWorkspaceScope, businessIds: readonly string[]) {
      return queryOptions({
        queryKey: myNoticeQueryKeys.enteredAmounts(scope, businessIds),
        queryFn: ({ signal }) => listMyEnteredAmountsWith(request, { businessIds, signal }),
        ...returnToWindowPolicy
      });
    },
    /** 사업장을 바꾸는 동안 앞 사업장의 표시를 남기지 않는다. */
    entered(scope: PrivateWorkspaceScope, businessIds: readonly string[]) {
      return queryOptions({
        queryKey: myNoticeQueryKeys.entered(scope, businessIds),
        queryFn: ({ signal }) => listMyEnteredAuctionsWith(request, { businessIds, signal }),
        ...returnToWindowPolicy
      });
    },
    bidHistory(scope: PrivateWorkspaceScope, businessIds: readonly string[]) {
      return queryOptions({
        queryKey: myNoticeQueryKeys.bidHistory(scope, businessIds),
        queryFn: ({ signal }) => summarizeMyBidHistoryWith(request, { businessIds, signal }),
        placeholderData: keepPreviousData
      });
    }
  };
}
