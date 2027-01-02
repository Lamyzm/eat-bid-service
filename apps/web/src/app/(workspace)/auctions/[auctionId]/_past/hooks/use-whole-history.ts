/** @module 책임: 이 학교의 처음 공고부터의 낙찰과 내 사업장이 넣은 값을 읽는다. 펼친 칸에서 전체 기간을 고른 동안에만 부른다. */
'use client';

import { skipToken, useQuery } from '@tanstack/react-query';

import { myOrganizationQueries } from '@/api/account';
import { organizationQueries } from '@/api/organizations';
import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { itemsQuery, type ItemPick } from '@/app/(workspace)/auctions/[auctionId]/_utils/item-pick';
import {
  joinReads,
  readOf,
  type ReadState
} from '@/app/(workspace)/auctions/[auctionId]/_utils/read-state';

import {
  NO_HISTORY,
  ownHistoryIn,
  wholeHistoryIn,
  type OwnHistory,
  type WholeHistory
} from '../utils/whole-history';

const NONE: readonly [WholeHistory, readonly OwnHistory[]] = [NO_HISTORY, []];

/** 앞이 학교의 공개 기록, 뒤가 내 사업장이 넣은 값이다. 하나라도 못 읽으면 실패다. 내 값만 빼고 그리면 넣지 않은 것으로 읽힌다. */
export function useWholeHistory(
  /** 전체 기간을 보지 않으면 null이고 읽지 않는다. */
  items: readonly ItemPick[] | null
): ReadState<readonly [WholeHistory, readonly OwnHistory[]]> {
  const { scope, reads } = useAuctionScope();
  const organizationId = reads.rounds?.organizationId ?? null;
  const school = useQuery({
    ...organizationQueries.history(organizationId ?? '0', itemsQuery(items ?? [])),
    ...(organizationId === null || items === null ? { queryFn: skipToken } : {}),
    select: wholeHistoryIn
  });
  const mine = useQuery({
    ...myOrganizationQueries.bids(scope, organizationId ?? '0'),
    ...(organizationId === null || items === null ? { queryFn: skipToken } : {}),
    select: ownHistoryIn
  });
  // 보지 않는 동안에는 받아 둔 기록도 내지 않는다. 내면 2년 그림에서 공고를 고를 때마다 전체 기간의 명단을 따로 읽는다.
  if (items === null) return { kind: 'pending' };
  if (organizationId === null) return { kind: 'ready', value: NONE, refreshing: false };
  return joinReads(readOf(school), readOf(mine));
}
