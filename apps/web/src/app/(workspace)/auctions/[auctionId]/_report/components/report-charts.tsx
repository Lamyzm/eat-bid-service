/** @module 책임: 보고서의 그림 둘 — 이 학교 지난 낙찰과 지역 낙찰 분포 — 을 종이 폭에 맞춰 그린다. 화면의 그림과 같은 셈을 쓴다. */
import { cn } from '@/shared/lib/cn';

import {
  PastAxis,
  PastPlotLayers,
  PastTags
} from '@/app/(workspace)/auctions/[auctionId]/_past/components/past-plot';
import { crowdPath } from '@/app/(workspace)/auctions/[auctionId]/_past/utils/past-crowd';
import { pastPlot } from '@/app/(workspace)/auctions/[auctionId]/_past/utils/past-plot';
import { pastScale } from '@/app/(workspace)/auctions/[auctionId]/_past/utils/past-scale';
import type { PastSeries } from '@/app/(workspace)/auctions/[auctionId]/_past/utils/past-series';
import { shownIndexOf } from '@/app/(workspace)/auctions/[auctionId]/_past/utils/past-view';
import { pastTags } from '@/app/(workspace)/auctions/[auctionId]/_past/utils/past-tags';
import { barAt, type MarketShape } from '@/app/(workspace)/auctions/[auctionId]/_region/utils/bars';
import type { Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

/** A4 세로에서 여백을 뺀 폭에 맞춘 그림의 자리다. */
const PLOT = { width: 660, height: 196, left: 46, right: 160 } as const;

export function PastChart({
  rounds,
  openId,
  series
}: {
  readonly rounds: readonly Round[];
  /** 지금 연 공고다. 그림에 있으면 그 열을 고른다. */
  readonly openId: string;
  readonly series: readonly PastSeries[];
}) {
  const { width, height, left, right } = PLOT;
  const inner = { width: width - left - right, height };
  const active = shownIndexOf(rounds, openId);
  const scale = pastScale({ rounds, height, told: series });
  const plot = pastPlot({ width: inner.width, scale, rounds, series });
  const tags = pastTags({ scale, round: rounds[active], series, floor: true });
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className='block w-full'>
      <PastAxis ticks={scale.ticks} x={left - 8} ink='fill-ink-3' />
      <g transform={`translate(${left} 0)`}>
        <PastPlotLayers
          plot={plot}
          ticks={scale.ticks}
          {...inner}
          active={active}
          band='fill-plot-focus'
          under={
            <path
              d={crowdPath(rounds, plot.column, scale)}
              className='fill-none stroke-plot-haze'
              strokeWidth={4}
              strokeLinecap='round'
            />
          }
        />
      </g>
      <g transform={`translate(${width - right} 0)`}>
        <PastTags tags={tags} nameWidth={right - 70} />
      </g>
    </svg>
  );
}

const BARS = 48;
const BELOW_FLOOR_RATE = 2.2;

export function MarketChart({
  market,
  floorRate,
  reference
}: {
  readonly market: MarketShape;
  readonly floorRate: number;
  readonly reference: Rate | null;
}) {
  const from = floorRate - BELOW_FLOOR_RATE;
  const bars = market.barsOf(from, BARS, 1);
  const highest = Math.max(1, ...bars.map(({ count }) => count));
  const hit = barAt(bars, reference?.at ?? null);
  const ticks = Array.from({ length: 5 }, (_, index) => Math.ceil(from) + index);
  return (
    <>
      <div data-part='bars'>
        {bars.map(({ from: at, count }, index) => (
          <span
            key={at}
            className={cn('flex-1', index === hit ? 'bg-plot-won' : 'bg-plot-market')}
            style={{ height: `${(count / highest) * 100}%` }}
          />
        ))}
      </div>
      <div data-part='axis'>
        {ticks.map((value) => (
          <span key={value} style={{ left: `${((value - from) / (BARS / 10)) * 100}%` }}>
            {value}%
          </span>
        ))}
      </div>
    </>
  );
}
