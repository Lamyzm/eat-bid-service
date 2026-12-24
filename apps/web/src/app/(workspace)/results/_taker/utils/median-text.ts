/** @module 책임: 고른 업체의 낙찰값이 하한보다 대개 얼마나 높았는지와, 공고를 다 싣지 못했을 때 몇 건만 보이는지를 적는다. */
import type { MyWinnerRankingV1Response } from '@eatbid/contracts/api/v1/me';

import { formatCount, formatPercentPointDelta } from '@/shared/lib/number-format';

export function medianText(winner: MyWinnerRankingV1Response['winner']): string {
  if (winner === undefined) return '';
  const { medianAboveFloor, total, auctions } = winner;
  return [
    medianAboveFloor === null
      ? null
      : `낙찰값과 하한의 차이 중앙값 ${formatPercentPointDelta(medianAboveFloor.value).replace('+', '')}`,
    total > auctions.length ? `최근 ${formatCount(auctions.length)}만 보여요` : null
  ]
    .filter((part) => part !== null)
    .join(', ');
}
