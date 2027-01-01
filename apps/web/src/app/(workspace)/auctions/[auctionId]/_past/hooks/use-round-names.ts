/** @module 책임: 날짜순과 공고 비교에서 오른쪽 명단이 보일 줄과, 명단이나 그림에서 업체를 눌렀을 때 그 업체의 줄을 켜고 끄는 일을 낸다. */
'use client';

import { useCallback, useMemo } from 'react';

import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import { pointOf, type Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { firmsOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/round-book';
import { flipParty, namePick } from '../utils/line-pick';
import { nameRows, namesStateOf } from '../utils/round-names';
import type { PastPicks } from './use-past-view';
import type { useRoundsPicture } from './use-rounds-picture';

export function useRoundNames(
  { rounds, lines, picked, values, roster }: ReturnType<typeof useRoundsPicture>,
  { showLine, flipFirm }: Pick<PastPicks, 'showLine' | 'flipFirm'>
) {
  const { businesses, standing } = useStanding();
  const { book } = roster;
  const ownParty = standing?.supplierPartyId ?? null;
  const own = useMemo(
    () => new Set(businesses.flatMap(({ supplierPartyId }) => supplierPartyId ?? [])),
    [businesses]
  );
  const rows = useMemo(
    () =>
      picked === undefined
        ? []
        : nameRows({
            round: picked,
            rows: book.get(picked.auctionId) ?? [],
            own,
            standingBid: pointOf(picked, ownParty) !== null,
            values: values.of(picked.auctionId)
          }),
    [picked, book, own, ownParty, values]
  );
  const firms = useMemo(() => firmsOf(rounds, book), [rounds, book]);
  const pick = useMemo(
    () => namePick(lines, ownParty, { showLine, flipFirm }),
    [lines, ownParty, showLine, flipFirm]
  );
  const onFirm = useCallback(
    (party: string, name: string) =>
      flipParty(lines, ownParty, { showLine, flipFirm }, party, name),
    [lines, ownParty, showLine, flipFirm]
  );
  const nameOf = (round: Round, party: string) =>
    book.get(round.auctionId)?.find((row) => row.party === party)?.name ?? '이름 없는 업체';
  return { rows, firms, own, pick, state: namesStateOf(picked, roster), onFirm, nameOf };
}
