/** @module 책임: 개찰한 공고 하나를 네모 하나로 놓아 낙찰·하한 위·하한미달의 비율을 보이는 그림을 그린다. 네모 크기는 SVG가 자리에 맞춘다. */
import { LegendMark, TileLegend } from '@/shared/ui/expand-board/tile-face';

import { MONTH_TOTAL } from '../utils/results-sample';

const COLUMNS = 14;
const STEP = 41;
const SIZE = 36.5;

export function ResultWaffle() {
  const { won, above, below } = MONTH_TOTAL;
  const total = won + above + below;
  const rows = Math.ceil(total / COLUMNS);
  return (
    <svg
      viewBox={`0 0 ${COLUMNS * STEP - (STEP - SIZE)} ${rows * STEP - (STEP - SIZE)}`}
      preserveAspectRatio='xMinYMax meet'
      aria-hidden
      className='min-h-0 w-full flex-1'
    >
      {Array.from({ length: total }, (_, index) => (
        <rect
          key={index}
          x={(index % COLUMNS) * STEP}
          y={Math.floor(index / COLUMNS) * STEP}
          width={SIZE}
          height={SIZE}
          rx='5'
          className={
            index < won
              ? 'fill-tile-won'
              : index < won + above
                ? 'fill-tile-mark'
                : 'fill-tile-track'
          }
        />
      ))}
    </svg>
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
