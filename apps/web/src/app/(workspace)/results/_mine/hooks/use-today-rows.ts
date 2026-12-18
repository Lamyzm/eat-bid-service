/**
 * @module 책임: 오늘 띠가 읽을 장부 줄을 고른다. 고른 조건이 이번 달·결과 칩 없음이면 목록의 즉시 반영 줄을 그대로 쓰고, 다른 달이나 칩을
 * 골랐으면 이번 달 장부 첫 쪽을 따로 읽는다(RSC가 같은 key로 넘겨 둔 것).
 */
'use client';

import type { MyAuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';
import { useInfiniteQuery } from '@tanstack/react-query';

import {
  myResultsQueries,
  type MyLedgerConditions,
  type PrivateWorkspaceScope
} from '@/api/account';
import {
  isTodayConditions,
  todayConditionsOf
} from '@/app/(workspace)/results/_utils/results-search';

/** 띠를 아직 못 읽었으면 null이다 — 빈 날(`오늘 개찰하는 내 공고는 없어요`)과 가른다. */
export function useTodayRows(
  scope: PrivateWorkspaceScope,
  conditions: MyLedgerConditions,
  liveRows: readonly MyAuctionLedgerRowWire[]
): readonly MyAuctionLedgerRowWire[] | null {
  const same = isTodayConditions(conditions);
  const query = useInfiniteQuery({
    ...myResultsQueries.ledger(scope, todayConditionsOf(conditions)),
    enabled: !same
  });
  if (same) return liveRows;
  const first = query.data?.pages[0];
  return first?.kind === 'ledger' ? first.response.rows : null;
}
