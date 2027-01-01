/** @module 책임: 펼친 지난 낙찰의 그림에 세울 공고를 고르고 그 공고들의 명단을 읽어 붙인다. */
'use client';

import { useMemo } from 'react';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { useRoundBook } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-round-book';
import { withPoints } from '@/app/(workspace)/auctions/[auctionId]/_utils/round-book';
import { shownRounds, type PastView } from '../utils/past-view';
import type { RoundChoices } from './use-round-choices';

export function useShownRounds(
  // 고른 것 전체에 묶으면 세로축이나 선만 바꿔도 회차가 새로 생겨 표와 명단까지 다시 그린다. 쓰는 것만 꺼내 묶는다.
  { mode, reach }: PastView,
  choices: RoundChoices
) {
  const { openedAt } = useAuctionScope().notice;
  const bare = useMemo(
    () => shownRounds({ mode, reach }, { ...choices, openedAt }),
    [mode, reach, choices, openedAt]
  );
  const newestFirst = useMemo(() => bare.toReversed().map(({ auctionId }) => auctionId), [bare]);
  const { book, waiting, failed } = useRoundBook(newestFirst);
  const rounds = useMemo(() => bare.map((round) => withPoints(round, book)), [bare, book]);
  return { rounds, newestFirst, roster: { book, waiting, failed } };
}
