/** @module 책임: 개찰한 공고 하나를 네모 하나로 놓아 낙찰·하한 위·하한미달의 비율을 보이는 그림을 그린다. 한 줄에 몇 개를 놓을지는 자리의 가로세로 비율이 정한다. */
import type { CSSProperties } from 'react';

import { cn } from '@/shared/lib/cn';
import { LegendMark, TileLegend } from '@/shared/ui/expand-board/tile-face';

import { MONTH_TOTAL } from '../utils/results-sample';

/** 자리가 보통이면 15개, 납작하면(휴대폰) 22개를 한 줄에 놓는다. 줄 수를 함께 넘겨 CSS가 높이를 넘지 않는 네모 크기를 고른다. */
const COLUMNS = 15;
const FLAT_COLUMNS = 22;

const TOTAL = MONTH_TOTAL.won + MONTH_TOTAL.above + MONTH_TOTAL.below;

/** 낙찰, 하한 위, 하한미달 차례로 채운다. */
function squareColor(index: number): string {
  if (index < MONTH_TOTAL.won) return 'bg-tile-won';
  if (index < MONTH_TOTAL.won + MONTH_TOTAL.above) return 'bg-tile-mark';
  return 'bg-tile-track';
}

export function ResultWaffle() {
  return (
    <div
      aria-hidden
      className='flex min-h-0 w-full flex-1 items-end [container-type:size]'
      style={
        {
          '--rows': Math.ceil(TOTAL / COLUMNS),
          '--flat-rows': Math.ceil(TOTAL / FLAT_COLUMNS)
        } as CSSProperties
      }
    >
      <div className='grid w-[min(100cqw,100cqh*15/var(--rows))] grid-cols-15 [@container(aspect-ratio>5)]:w-[min(100cqw,100cqh*22/var(--flat-rows))] [@container(aspect-ratio>5)]:grid-cols-22'>
        {Array.from({ length: TOTAL }, (_, index) => (
          <span key={index} className='aspect-square p-[5%]'>
            <span className={cn('block size-full rounded-[18%]', squareColor(index))} />
          </span>
        ))}
      </div>
    </div>
  );
}

export function ResultLegend() {
  return (
    <TileLegend>
      <LegendMark className='bg-tile-mark'>하한 위 {MONTH_TOTAL.above}</LegendMark>
      <LegendMark className='bg-tile-track'>하한미달 {MONTH_TOTAL.below}</LegendMark>
    </TileLegend>
  );
}
