/** @module 책임: 펼친 지난 낙찰의 그림에 세울 공고를 고르고 그 공고들의 명단을 읽어 붙인다. */
'use client';

import { useMemo } from 'react';

import { useRoundBook } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-round-book';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { withPoints } from '@/app/(workspace)/auctions/[auctionId]/_utils/round-book';
import { comparedOf, shownRounds, type PastView } from '../utils/past-view';

export function useShownRounds(
  // 고른 것 전체에 묶으면 세로축이나 선만 바꿔도 회차가 새로 생겨 표와 명단까지 다시 그린다. 쓰는 것만 꺼내 묶는다.
  { mode, recent, compared: chosen }: PastView,
  timed: readonly Round[],
  all: readonly Round[]
) {
  const awarded = useMemo(() => timed.filter(({ win }) => win !== null), [timed]);
  const everyAwarded = useMemo(() => all.filter(({ win }) => win !== null), [all]);
  const compared = useMemo(() => comparedOf({ compared: chosen }, awarded), [chosen, awarded]);
  const bare = useMemo(
    () => shownRounds({ mode, recent }, compared, awarded, everyAwarded),
    [mode, recent, compared, awarded, everyAwarded]
  );
  const newestFirst = useMemo(() => bare.toReversed().map(({ auctionId }) => auctionId), [bare]);
  const { book, waiting, failed } = useRoundBook(newestFirst);
  const rounds = useMemo(() => bare.map((round) => withPoints(round, book)), [bare, book]);
  return {
    rounds,
    newestFirst,
    /** 고를 수 있는 공고(고른 품목, 전체 품목)와 비교에 고른 공고다. */
    choices: { awarded, everyAwarded, compared },
    roster: { book, waiting, failed }
  };
}
