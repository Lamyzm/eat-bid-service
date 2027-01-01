/**
 * @module 책임: 지역 분포와 견줄 값 하나를 고른다. 명단이 나온 공고는 이 공고의 낙찰값, 개찰 전이거나 낙찰이 없는 공고는 이 학교의 직전 낙찰값이다. 어느 쪽인지
 * 정해지기 전에는 없다.
 */
'use client';

import { useOutcome } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-outcome';
import { usePriorRounds } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-prior-rounds';
import { rateOf, type Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';

export interface Reference {
  readonly rate: Rate;
  /** 그림 표지의 이름이다. */
  readonly name: '이 공고 낙찰' | '직전 낙찰';
  /** `…보다 낮은 값에 낙찰된 공고는`의 앞말이다. */
  readonly than: '이 공고' | '직전 낙찰';
  readonly floorRate: string | null;
}

/** 명단이 나온 이 공고의 낙찰값이다. 그 밖에는 null이다. */
export function useWinningRate(): Rate | null {
  const outcome = useOutcome();
  if (outcome.kind !== 'ready' || outcome.value.state !== 'opened') return null;
  const { outcome: result } = outcome.value;
  return result.state === 'awarded' && result.winning !== null
    ? rateOf(result.winning.rate.value)
    : null;
}

export function useReference(own: string | null): Reference | null {
  const outcome = useOutcome();
  const winning = useWinningRate();
  const rounds = usePriorRounds();
  if (outcome.kind !== 'ready') return null;
  if (winning !== null)
    return { rate: winning, name: '이 공고 낙찰', than: '이 공고', floorRate: own };
  const last =
    rounds.kind === 'ready' ? rounds.value.findLast(({ win }) => win !== null) : undefined;
  return last === undefined || last.win === null
    ? null
    : { rate: last.win.rate, name: '직전 낙찰', than: '직전 낙찰', floorRate: last.floorRate };
}
