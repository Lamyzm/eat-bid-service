/**
 * @module 책임: 지역 낙찰의 0.1%p 막대 분포를 크게 그린다. 고른 사업장의 값이 든 막대는 그 값의 색, 견줄 낙찰값이 든 막대는 호박색이다. 막대를 짚으면 범위와 건수가
 * 뜬다.
 */
'use client';

import { useMemo, useState } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';

import type { OwnMark } from '../hooks/use-own-mark';
import type { Reference } from '../hooks/use-reference';
import { barAt, type MarketBar, type MarketShape } from '../utils/bars';
import { spreadPins } from '../utils/spread';
import { SpreadPins } from './spread-pins';

const BARS = 48;
/** 축의 왼쪽 끝이 하한율보다 이만큼(%p) 낮다. 하한율 90%면 87.8%부터 92.6%까지다. */
const BELOW_FLOOR_RATE = 2.2;
const OWN_BAR = { mine: 'bg-plot-mine', eatbid: 'bg-plot-k2' } as const;

function rangeText({ from, to }: MarketBar): string {
  return `${from.toFixed(1)}~${to.toFixed(1)}%`;
}

export function SpreadChart({
  market,
  floorRate,
  own,
  reference
}: {
  readonly market: MarketShape;
  readonly floorRate: number;
  readonly own: OwnMark | null;
  readonly reference: Reference | null;
}) {
  const [pointed, setPointed] = useState<number | null>(null);
  const from = floorRate - BELOW_FLOOR_RATE;
  const to = from + BARS / 10;
  const bars = useMemo(() => market.barsOf(from, BARS, 1), [market, from]);
  const highest = Math.max(1, ...bars.map(({ count }) => count));
  const hit = barAt(bars, reference?.rate.at ?? null);
  const ownHit = barAt(bars, own?.rate.at ?? null);
  const ticks = Array.from({ length: 6 }, (_, index) => Math.ceil(from) + index).filter(
    (value) => value < to
  );
  const tip = pointed === null ? undefined : bars[pointed];
  return (
    <div className='relative mx-1 mb-8 min-h-56 flex-1 sm:mx-2.5'>
      <div aria-hidden className='absolute inset-x-0 top-17 bottom-0 flex border-b-2 border-line'>
        {bars.map((bar, index) => (
          <div
            key={bar.from}
            className='relative flex h-full min-w-0 flex-1 items-end px-px'
            onPointerEnter={() => setPointed(index)}
            onPointerLeave={() => setPointed((before) => (before === index ? null : before))}
          >
            <span
              className={cn(
                'w-full rounded-t-badge transition-[height] duration-(--motion-duration-panel)',
                index === ownHit && own !== null
                  ? OWN_BAR[own.kind]
                  : index === hit
                    ? 'bg-plot-won'
                    : 'bg-plot-market',
                index === pointed && 'brightness-90'
              )}
              style={{ height: `${(bar.count / highest) * 100}%` }}
            />
          </div>
        ))}
        {tip === undefined || pointed === null ? null : (
          <span
            className='pointer-events-none absolute z-1 rounded-row bg-ink-1 px-2.5 py-1.5 text-label font-semibold whitespace-nowrap text-panel tabular-nums'
            style={{
              left: `${((pointed + 0.5) / BARS) * 100}%`,
              bottom: `calc(${(tip.count / highest) * 100}% + 0.5rem)`,
              transform: `translateX(-${((pointed + 0.5) / BARS) * 100}%)`
            }}
          >
            {rangeText(tip)}, {formatCount(tip.count)}
          </span>
        )}
      </div>
      <SpreadPins pins={spreadPins(market, reference, own)} from={from} to={to} />
      <div aria-hidden className='absolute inset-x-0 top-full pt-2'>
        {ticks.map((value) => (
          <span
            key={value}
            className='absolute -translate-x-1/2 text-table font-medium text-ink-3 tabular-nums'
            style={{ left: `${((value - from) / (to - from)) * 100}%` }}
          >
            {value}%
          </span>
        ))}
      </div>
      <table className='sr-only'>
        <caption>낙찰률 0.1%p 간격의 낙찰 건수</caption>
        <thead>
          <tr>
            <th scope='col'>낙찰률</th>
            <th scope='col'>건수</th>
          </tr>
        </thead>
        <tbody>
          {bars
            .filter(({ count }) => count > 0)
            .map((bar) => (
              <tr key={bar.from}>
                <th scope='row'>{rangeText(bar)}</th>
                <td>{formatCount(bar.count)}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
