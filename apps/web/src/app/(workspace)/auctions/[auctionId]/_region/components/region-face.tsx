/** @module 책임: 지역 낙찰률 칸의 기본 모습 — 가운데 값, 센 낙찰 수, 0.2%p 막대 — 을 그린다. 이 공고의 낙찰값이 든 막대만 호박색이다. */
import { cn } from '@/shared/lib/cn';
import { formatCount, formatValuePercent } from '@/shared/lib/number-format';
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import type { Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { barAt, type MarketShape } from '../utils/bars';

const BARS = 18;
const BELOW_FLOOR_RATE = 1.8;

export function RegionFace({
  market,
  floorRate,
  won
}: {
  /** 견줄 조건을 모르는 공고면 null이다. */
  readonly market: MarketShape | null;
  readonly floorRate: number;
  readonly won: Rate | null;
}) {
  if (market === null)
    return (
      <>
        <TileNumber size='name'>모름</TileNumber>
        <TileCaption>공고에 지역이나 하한율이 없어 비교할 낙찰 기록을 찾지 못했어요</TileCaption>
      </>
    );
  if (market.total === 0 || market.median === null)
    return (
      <>
        <TileNumber size='fact'>0건</TileNumber>
        <TileCaption>지난 1년 이 지역에 같은 조건의 낙찰이 없어요</TileCaption>
      </>
    );
  const bars = market.barsOf(floorRate - BELOW_FLOOR_RATE, BARS);
  const highest = Math.max(1, ...bars.map(({ count }) => count));
  const hit = barAt(bars, won?.at ?? null);
  return (
    <>
      <TileNumber size='fact'>{formatValuePercent(market.median)}</TileNumber>
      <TileCaption>지난 1년 {formatCount(market.total)}의 가운데 값</TileCaption>
      <TileFigure>
        <div aria-hidden className='flex h-full items-end gap-1'>
          {bars.map(({ from, count }, index) => (
            <span
              key={from}
              className={cn(
                'min-w-0 flex-1 rounded-t-badge',
                index === hit ? 'bg-plot-won' : 'bg-plot-market'
              )}
              style={{ height: `${Math.max(3, (count / highest) * 100)}%` }}
            />
          ))}
        </div>
      </TileFigure>
    </>
  );
}
