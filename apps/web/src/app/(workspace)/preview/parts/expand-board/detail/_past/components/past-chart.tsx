/**
 * @module 책임: 지난 낙찰을 세 줄(실제 낙찰, 내 값, eatbid 추천)로 그린다. 선은 자리에 맞춰 늘어나는 SVG이고 점과 달 이름은 HTML이라, 칸이 커져도 점과 글자가
 * 찌그러지지 않는다.
 */
import type { ComponentProps } from 'react';

import { cn } from '@/shared/lib/cn';
import type { TileTone } from '@/shared/ui/expand-board/board-tile';
import { LegendMark, TileLegend } from '@/shared/ui/expand-board/tile-face';

import { PAST_AWARDS, pastPoint, type PastSeries } from '../utils/past-awards';

interface Series {
  readonly key: PastSeries;
  readonly name: string;
  /** 선의 뜻 색이다. 낙찰은 칸 색과 상관없이 늘 같은 호박이라 없다. */
  readonly tone?: TileTone;
}

/** 뒤에 적은 것이 위에 그려진다. */
const SERIES: readonly Series[] = [
  { key: 'eatbid', name: 'eatbid 추천', tone: 'teal' },
  { key: 'mine', name: '청솔푸드', tone: 'sky' },
  { key: 'awarded', name: '실제 낙찰' }
];

const markColor = (tone: Series['tone']) => (tone === undefined ? 'bg-tile-won' : 'bg-tile-mark');

export function PastChart() {
  return (
    <div className='flex min-h-0 flex-1 flex-col gap-1'>
      <div className='relative min-h-0 flex-1'>
        <svg
          viewBox='0 0 100 100'
          preserveAspectRatio='none'
          aria-hidden
          className='absolute inset-0 size-full'
        >
          {[25, 50, 75].map((y) => (
            <path
              key={y}
              d={`M0 ${y}H100`}
              vectorEffect='non-scaling-stroke'
              className='stroke-tile-line'
            />
          ))}
          {SERIES.map(({ key, tone }) => (
            <polyline
              key={key}
              points={PAST_AWARDS.map((award, index) => {
                const { x, y } = pastPoint(index, award[key]);
                return `${x},${y}`;
              }).join(' ')}
              fill='none'
              strokeWidth='2.5'
              vectorEffect='non-scaling-stroke'
              data-tile-tone={tone}
              className={tone === undefined ? 'stroke-tile-won' : 'stroke-tile-mark'}
            />
          ))}
        </svg>
        {SERIES.flatMap(({ key, tone }) =>
          PAST_AWARDS.map((award, index) => {
            const { x, y } = pastPoint(index, award[key]);
            return (
              <span
                key={`${key}-${index}`}
                aria-hidden
                data-tile-tone={tone}
                className={cn('absolute size-2.5 -translate-1/2 rounded-full', markColor(tone))}
                style={{ left: `${x}%`, top: `${y}%` }}
              />
            );
          })
        )}
      </div>
      <ol
        aria-label='지난 낙찰 값'
        className='flex shrink-0 text-center text-table text-tile-sub tabular-nums'
      >
        {PAST_AWARDS.map(({ month, awarded }, index) => (
          <li key={index} className='grid min-w-0 flex-1'>
            <span>
              {month}
              <span className='hidden @min-[24rem]/figure:inline'>월</span>
            </span>
            <span className='hidden font-bold text-tile-ink @min-[42rem]/figure:block'>
              {awarded}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function PastLegend({ place }: Pick<ComponentProps<typeof TileLegend>, 'place'>) {
  return (
    <TileLegend place={place}>
      {SERIES.toReversed().map(({ key, name, tone }) => (
        <LegendMark key={key} tone={tone} className={cn('rounded-full', markColor(tone))}>
          {name}
        </LegendMark>
      ))}
    </TileLegend>
  );
}
