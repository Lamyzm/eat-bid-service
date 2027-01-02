/** @module 책임: 보이는 공고들의 명단을 열두 건씩 나눠 읽어 이름과 값의 책으로 모은다. 다 오기 전에는 온 만큼만 담는다. */
'use client';

import { useMemo } from 'react';
import { useQueries, type UseQueryResult } from '@tanstack/react-query';
import type { AuctionRostersV1Response } from '@eatbid/contracts/api/v1/auctions';

import { auctionQueries } from '@/api/auctions';

import { entrantsIn, presentBook, type RoundBook } from '../_utils/round-book';

/** 한 번에 묻는 명단 수의 끝이다(계약의 상한). */
const PER_READ = 12;

export interface BookRead {
  readonly book: RoundBook;
  readonly entrants: ReadonlyMap<string, number>;
  readonly waiting: boolean;
  readonly failed: boolean;
  readonly retry: () => void;
}

function together(results: UseQueryResult<AuctionRostersV1Response>[]) {
  return {
    responses: results.flatMap(({ data }) => (data === undefined ? [] : [data])),
    waiting: results.some(({ isPending }) => isPending),
    failed: results.some(({ isError }) => isError),
    retry: () => {
      for (const { isError, refetch } of results) if (isError) void refetch();
    }
  };
}

/** 최근 공고가 첫 묶음이다. 보는 건수를 늘려도 앞서 읽은 묶음을 다시 묻지 않는다. */
export function useRoundBook(
  newestFirst: readonly string[],
  /** 켜져 있는 동안에는 새로 묻지 않고, 앞서 읽어 둔 명단만 낸다. */
  { isHeld = false }: { readonly isHeld?: boolean } = {}
): BookRead {
  const reads = Array.from({ length: Math.ceil(newestFirst.length / PER_READ) }, (_, index) =>
    newestFirst.slice(index * PER_READ, (index + 1) * PER_READ)
  );
  const { responses, waiting, failed, retry } = useQueries({
    queries: reads.map((ids) => ({ ...auctionQueries.rosters(ids), enabled: !isHeld })),
    combine: together
  });
  const book = useMemo(() => presentBook(responses), [responses]);
  const entrants = useMemo(() => entrantsIn(responses), [responses]);
  return { book, entrants, waiting, failed, retry };
}
