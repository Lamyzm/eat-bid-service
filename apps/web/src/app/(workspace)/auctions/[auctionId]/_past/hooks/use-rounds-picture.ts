/** @module 책임: 날짜순과 공고 비교의 그림 재료 — 세운 공고와 `이번` 열, 줄, 짚거나 고른 공고 — 를 모은다. 전체 기간을 보는 동안에는 세운 공고가 없어 아무것도 읽지 않는다. */
'use client';

import { useMemo } from 'react';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { useOfferedValues } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-offered-values';
import { useOutcome } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-outcome';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import { useValuesOf } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-values-of';
import { valuedAuctionIds } from '@/app/(workspace)/auctions/[auctionId]/_utils/first-reads';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { sharesItem } from '../utils/now-column';
import { pastLines } from '../utils/past-lines';
import { seesWhole, shownIndexOf, type PastView } from '../utils/past-view';
import { useNowColumn } from './use-now-column';
import { usePastRegion } from './use-past-region';
import type { RoundChoices } from './use-round-choices';
import { useShownRounds } from './use-shown-rounds';

const NOT_ASKED: readonly string[] = [];

export function useRoundsPicture(
  view: PastView,
  choices: RoundChoices,
  timed: readonly Round[],
  hovered: string | null
) {
  const { notice } = useAuctionScope();
  const { businesses, standing } = useStanding();
  const outcome = useOutcome();
  const region = usePastRegion();
  const coming = useNowColumn();
  const { rounds, newestFirst, roster } = useShownRounds(view, choices);
  const compare = view.mode === 'compare';
  const isWhole = seesWhole(view);
  const now = compare || isWhole || !sharesItem(view.items, notice.items) ? null : coming;

  // 날짜순은 접힌 칸이 물은 것과 같은 공고를 물어 받은 답을 그대로 쓴다.
  const asked = compare
    ? newestFirst
    : valuedAuctionIds(
        notice.auctionId,
        outcome.kind === 'ready' && outcome.value.state === 'opened',
        timed.toReversed().map(({ auctionId }) => auctionId)
      );
  const values = useOfferedValues(useValuesOf(isWhole ? NOT_ASKED : asked));

  const { shown, mode, added } = view;
  const lines = useMemo(
    () => pastLines({ rounds, now, businesses, standing, values, region }, { shown, mode, added }),
    [rounds, now, businesses, standing, values, region, shown, mode, added]
  );
  const isNow = (auctionId: string | null) => now !== null && auctionId === now.auctionId;
  const indexOf = (wanted: readonly (string | null)[]) =>
    shownIndexOf(rounds, [...wanted, notice.auctionId], notice.openedAt);
  const onNow = isNow(view.picked);
  return {
    rounds,
    now,
    lines,
    /** 짚었거나 고른 열이다. 마지막 공고 다음이면 `이번` 열이다. */
    active: isNow(hovered ?? view.picked) ? rounds.length : indexOf([hovered, view.picked]),
    onNow,
    picked: onNow ? undefined : rounds[indexOf([view.picked])],
    values,
    roster
  };
}
