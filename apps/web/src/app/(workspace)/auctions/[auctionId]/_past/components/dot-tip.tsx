/** @module 책임: 공고 비교에서 짚은 업체 점 옆에 등수, 이름, 값, 낙찰과의 차이를 띄운다. 그림 밖으로 나가지 않게 자리를 비킨다. */
import { nameWidth } from '@/app/(workspace)/auctions/[auctionId]/_utils/label-width';
import { gapOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { placeOf, pointOf, type Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { formatPercentPointDelta, formatValuePercent } from '@/shared/lib/number-format';

import type { CrowdDot } from '../utils/past-crowd';

const HEIGHT = 46;

export function DotTip({
  dot,
  round,
  name,
  width
}: {
  readonly dot: CrowdDot;
  readonly round: Round;
  readonly name: string;
  readonly width: number;
}) {
  const rate = pointOf(round, dot.party);
  if (rate === null) return null;
  const won = round.win?.party === dot.party;
  const place = placeOf(rate, round, dot.party);
  const who = `${won ? '낙찰' : place === 0 ? '하한미달' : place === null ? '' : `${place}등`} ${name}`;
  const value =
    won || round.win === null
      ? formatValuePercent(rate.text)
      : `${formatValuePercent(rate.text)}, 낙찰보다 ${formatPercentPointDelta(gapOf(rate, round.win.rate).text)}`;
  const wide = Math.max(nameWidth(who), nameWidth(value)) + 22;
  const left = Math.max(2, Math.min(width - wide - 2, dot.x - wide / 2));
  const top = dot.y < 64 ? dot.y + 14 : dot.y - 60;
  return (
    <g transform={`translate(${left} ${top})`} pointerEvents='none'>
      <rect width={wide} height={HEIGHT} rx={10} className='fill-ink-1' />
      <text x={11} y={19} className='fill-panel text-table font-bold'>
        {who.trim()}
      </text>
      <text x={11} y={37} className='fill-panel text-table font-semibold tabular-nums'>
        {value}
      </text>
    </g>
  );
}
