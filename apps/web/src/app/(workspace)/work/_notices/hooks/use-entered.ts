/** @module 책임: 고른 사업장들이 넣은 것을 확인한 공고를 읽어, 공고마다 넣은 사업장을 찾는 함수를 돌려준다. 못 읽었거나 답에 없는 공고는 넣었는지 모르므로 아무것도 보이지 않는다. */
'use client';

import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { myNoticeQueries } from '@/api/account';

import { useNoticeScope } from '@/app/(workspace)/work/_hooks/use-notice-scope';
import { usePickedBusinesses } from '@/app/(workspace)/work/_hooks/use-picked-businesses';

/** 이 공고를 넣은 사업장이다. 비어 있으면 넣지 않은 것이 아니라 모르는 것이다. */
export type EnteredBy = (auctionId: string) => readonly string[];

const NONE: readonly string[] = [];

export function useEntered(): EnteredBy {
  const { scope } = useNoticeScope();
  const { picked } = usePickedBusinesses();
  const { data } = useQuery(myNoticeQueries.entered(scope, picked));
  return useMemo(() => {
    const entered = new Map(
      data?.kind === 'entered'
        ? data.response.auctions.map(({ auctionId, businessIds }) => [auctionId, businessIds])
        : []
    );
    return (auctionId) => entered.get(auctionId) ?? NONE;
  }, [data]);
}
