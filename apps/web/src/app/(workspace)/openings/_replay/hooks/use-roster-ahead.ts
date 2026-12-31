/** @module 책임: 곧 열 공고의 명단을 미리 받는다. 줄을 훑고 지나가는 동안에는 받지 않고, 한 공고에 잠깐 머물렀을 때만 받는다. */
'use client';

import type { ElapsedMilliseconds } from '@eatbid/domain';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { auctionQueries } from '@/api/auctions';
import { settleWait } from '@/shared/lib/time-policy';

/** 한 공고에 이만큼 머무르면 열 공고로 본다. */
const STAY: ElapsedMilliseconds = settleWait.row;

/** @param key 받을 공고의 id를 쉼표로 이은 글이다. 비면 받지 않는다. */
export function useRosterAhead(key: string): void {
  const client = useQueryClient();
  useEffect(() => {
    if (key === '') return;
    const timer = window.setTimeout(() => {
      for (const auctionId of key.split(','))
        void client.prefetchQuery(auctionQueries.rosterWithDraw(auctionId));
    }, STAY);
    return () => window.clearTimeout(timer);
  }, [client, key]);
}
