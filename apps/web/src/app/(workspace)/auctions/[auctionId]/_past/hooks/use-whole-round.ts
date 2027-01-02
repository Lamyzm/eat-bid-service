/**
 * @module 책임: 전체 기간 그림에서 고른 공고 하나의 명단과 eatbid 값을 읽어 머리글과 명단 줄로 만든다. 읽어 둔 2년 안의 공고면 그 회차가 낙찰 업체와 품목을 말하고, 더
 * 오래된 공고는 명단에서 찾는다.
 * 방향키로 수백 건을 훑는 동안 지나가는 공고마다 묻지 않고, 멈춘 공고만 묻는다.
 */
'use client';

import type { ElapsedMilliseconds } from '@eatbid/domain';
import { useEffect, useMemo, useState } from 'react';

import { useOfferedValues } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-offered-values';
import { useRoundBook } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-round-book';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import { useValuesOf } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-values-of';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { settleWait } from '@/shared/lib/time-policy';

import { nameRows, namesStateOf } from '../utils/round-names';
import type { WholeRound } from '../utils/whole-history';
import { rosterRound } from '../utils/whole-round';

const SETTLED: ElapsedMilliseconds = settleWait.row;

/** 공고를 옮기는 중이면 참이다. 처음 고른 공고는 기다리지 않는다. */
function useMoving(auctionId: string | undefined): boolean {
  const [stayed, setStayed] = useState(auctionId);
  useEffect(() => {
    const timer = setTimeout(() => setStayed(auctionId), SETTLED);
    return () => clearTimeout(timer);
  }, [auctionId]);
  return stayed !== undefined && stayed !== auctionId;
}

export function useWholeRound(
  {
    picked,
    active
  }: { readonly picked: WholeRound | undefined; readonly active: WholeRound | undefined },
  known: readonly Round[]
) {
  const { businesses, standing } = useStanding();
  const ids = useMemo(() => (picked === undefined ? [] : [picked.auctionId]), [picked]);
  const isHeld = useMoving(picked?.auctionId);
  const { book, entrants: counts, waiting, failed, retry } = useRoundBook(ids, { isHeld });
  const values = useOfferedValues(useValuesOf(ids, { isHeld }));
  const rows = picked === undefined ? undefined : book.get(picked.auctionId);
  const entrants = picked === undefined ? undefined : counts.get(picked.auctionId);
  const round = useMemo(
    () => (picked === undefined ? undefined : rosterRound(picked, known, { rows, entrants })),
    [picked, known, rows, entrants]
  );
  const own = useMemo(
    () => new Set(businesses.flatMap(({ supplierPartyId }) => supplierPartyId ?? [])),
    [businesses]
  );
  const ownParty = standing?.supplierPartyId ?? null;
  const names = useMemo(
    () =>
      round === undefined || rows === undefined
        ? []
        : nameRows({
            round,
            rows,
            own,
            standingBid: rows.some(({ party }) => party === ownParty),
            values: values.of(round.auctionId)
          }),
    [round, rows, own, ownParty, values]
  );
  return {
    round,
    /** 머리글이 말하는 공고다. 짚은 공고는 명단을 읽지 않아 낙찰 업체를 모를 수 있다. */
    told: active === undefined || active === picked ? round : rosterRound(active, known),
    names,
    state: namesStateOf(picked, { book, waiting, failed }),
    retry
  };
}
