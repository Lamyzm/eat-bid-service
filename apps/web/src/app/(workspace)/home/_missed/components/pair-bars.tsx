/**
 * @module 책임: 달마다 실제 낙찰과 고른 방식 값이면 낙찰을 두 막대로 나란히 그린다. 자리가 낮으면(휴대폰) 표에 자리를 내주고 사라진다(`missed.css`).
 */
import type { ValueMethod } from '@eatbid/contracts/api/v1/me';

import { LegendMark, TileLegend } from '@/shared/ui/expand-board/tile-face';

import { METHOD_COPY, type PairBar } from '../utils/present-methods';
import './missed.css';

function Bar({ count, share, mark }: PairBar['mine'] & { readonly mark: string }) {
  return (
    <span className='flex h-full min-w-0 flex-1 flex-col justify-end'>
      <span>{count}</span>
      <span
        className={`min-h-0.5 rounded-t-badge ${mark}`}
        style={{ height: `calc((100% - 1.125rem) * ${share})` }}
      />
    </span>
  );
}

export function PairBars({
  bars,
  method
}: {
  readonly bars: readonly PairBar[];
  readonly method: ValueMethod;
}) {
  const { name } = METHOD_COPY[method];
  return (
    <div data-slot='pair-bars' className='min-h-0 max-h-56 flex-1 flex-col'>
      <TileLegend>
        <LegendMark className='bg-tile-won'>내 낙찰</LegendMark>
        <LegendMark className='bg-tile-mark'>{name} 값이면</LegendMark>
      </TileLegend>
      <ol className='flex min-h-0 flex-1 gap-1 text-center text-table leading-tight font-bold tabular-nums'>
        {bars.map(({ month, label, mine, method: replay }) => (
          <li key={month} className='flex min-w-0 flex-1 flex-col'>
            <span className='sr-only'>
              {label} 내 낙찰 {mine.count}건, {name} 값이면 {replay.count}건
            </span>
            <span aria-hidden className='flex min-h-0 flex-1 gap-0.5'>
              <Bar {...mine} mark='bg-tile-won' />
              <Bar {...replay} mark='bg-tile-mark' />
            </span>
            <span aria-hidden className='pt-0.5 font-medium tracking-tight text-tile-sub'>
              {label}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
