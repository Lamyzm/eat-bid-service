/** @module 책임: 한 공고에 넣은 내 값 가운데 낙찰값에 가장 가까운 것을 고른다. */
import type { MyWinnerRankingV1Response } from '@eatbid/contracts/api/v1/me';

import { compareDecimals } from '@/shared/lib/decimal-sum';

import { subtractRates } from '@/app/(workspace)/results/_utils/gap';

type Auction = NonNullable<MyWinnerRankingV1Response['winner']>['auctions'][number];

export interface ClosestMine {
  readonly businessId: string;
  readonly rate: string;
  readonly result: Auction['mine'][number]['result'];
}

/** 읽을 수 있는 내 값이 없으면 null이다. 낙찰값을 모르면 차례를 지켜 첫 값이다. */
export function closestMine({
  mine,
  winning
}: Pick<Auction, 'mine' | 'winning'>): ClosestMine | null {
  const valued = mine.flatMap(({ businessId, value, result }) =>
    value === null ? [] : [{ businessId, rate: value.rate.value, result }]
  );
  if (winning === null) return valued[0] ?? null;
  const far = ({ rate }: ClosestMine) => subtractRates(rate, winning.rate.value).replace(/^-/u, '');
  return valued.toSorted((left, right) => compareDecimals(far(left), far(right)))[0] ?? null;
}
