/**
 * @module 책임: 이 공고와 이 학교의 같은 품목 지난 회차에 대한 방식별 값을 읽는다. 회차를 먼저 읽어야 물을 공고를 안다.
 */
'use client';

import type { EatbidValues } from '../_utils/eatbid-value';
import { valuedAuctionIds } from '../_utils/first-reads';
import type { ReadState } from '../_utils/read-state';
import { useAuctionScope } from './use-auction-scope';
import { useOutcome } from './use-outcome';
import { useRounds } from './use-rounds';
import { useValuesOf } from './use-values-of';

export function useEatbidValues(): ReadState<EatbidValues> {
  const { notice } = useAuctionScope();
  const outcome = useOutcome();
  const rounds = useRounds();
  const ready = outcome.kind === 'ready' && rounds.kind !== 'pending';
  return useValuesOf(
    ready
      ? valuedAuctionIds(
          notice.auctionId,
          outcome.value.state === 'opened',
          rounds.kind === 'ready' ? rounds.value.toReversed().map(({ auctionId }) => auctionId) : []
        )
      : null
  );
}
