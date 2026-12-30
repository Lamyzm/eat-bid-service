/**
 * @module 책임: 공고마다 내가 넣은 금액과 eatbid 값이 있는지를 읽는다. 못 읽은 것은 비운다. 공고의 시각과 수는 이 답이 없어도 맞으므로 칸 전체를 실패로 만들지 않는다.
 */
'use client';

import { useQueries, useQuery } from '@tanstack/react-query';
import { maxNoticeValueIds } from '@eatbid/contracts/api/v1/me';
import { useMemo } from 'react';

import { myNoticeQueries } from '@/api/account';
import type { OpenAuction } from '@/api/auctions';

import { useHomeScope } from '@/app/(workspace)/home/_hooks/use-home-scope';
import { usePickedBusinesses } from '@/app/(workspace)/home/_hooks/use-picked-businesses';
import type { Facts } from '../utils/day-count';
import { idPages } from '../utils/id-pages';

/** @returns 아직 답을 기다리면 null이다. */
export function useNoticeFacts(notices: readonly OpenAuction[]): Facts | null {
  const { scope } = useHomeScope();
  const { picked } = usePickedBusinesses();
  const { data: enteredRead, isPending } = useQuery(myNoticeQueries.enteredAmounts(scope, picked));
  const pages = useMemo(
    () =>
      idPages(
        notices.map(({ auctionAttemptId }) => auctionAttemptId),
        maxNoticeValueIds
      ),
    [notices]
  );
  const states = useQueries({
    queries: pages.map((ids) => myNoticeQueries.states(scope, picked, ids)),
    combine: (results) => results.map((state) => ({ data: state.data, isPending: state.isPending }))
  });
  return useMemo(() => {
    if (isPending || states.some((state) => state.isPending)) return null;
    return {
      entered:
        enteredRead?.kind === 'entered'
          ? new Map(enteredRead.response.auctions.map((auction) => [auction.auctionId, auction]))
          : null,
      states: new Map(
        states.flatMap(({ data }) =>
          data?.kind === 'states'
            ? data.response.rows.map(({ auctionId, state }) => [auctionId, state] as const)
            : []
        )
      )
    };
  }, [enteredRead, isPending, states]);
}
