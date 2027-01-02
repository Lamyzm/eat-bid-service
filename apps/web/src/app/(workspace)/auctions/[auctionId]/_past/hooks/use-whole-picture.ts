/** @module 책임: 전체 기간의 그림 재료 — 처음 공고부터의 기록, 줄, 짚거나 고른 공고 — 를 모은다. 전체 기간을 고르기 전에는 아무것도 읽지 않는다. */
'use client';

import { useMemo } from 'react';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import { seesWhole, shownIndexOf, type PastView } from '../utils/past-view';
import { NO_HISTORY, type OwnHistory } from '../utils/whole-history';
import { wholeLines } from '../utils/whole-lines';
import { wholeRange } from '../utils/whole-plot';
import { useWholeHistory } from './use-whole-history';

const NO_OWN: readonly OwnHistory[] = [];

export function useWholePicture(view: PastView, hovered: string | null) {
  const { notice } = useAuctionScope();
  const { businesses, standing } = useStanding();
  const { items, shown, offset } = view;
  const read = useWholeHistory(seesWhole(view) ? items : null);
  const [history, own] = read.kind === 'ready' ? read.value : [NO_HISTORY, NO_OWN];
  const lines = useMemo(
    () => wholeLines(history, own, { businesses, standing, shown }),
    [history, own, businesses, standing, shown]
  );
  const { rounds } = history;
  const range = useMemo(() => wholeRange(rounds, lines, offset), [rounds, lines, offset]);
  const roundOf = (wanted: readonly (string | null)[]) =>
    rounds[shownIndexOf(rounds, [...wanted, notice.auctionId], notice.openedAt)];
  return {
    read,
    history,
    lines,
    range,
    active: roundOf([hovered, view.picked]),
    picked: roundOf([view.picked])
  };
}
