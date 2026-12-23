/**
 * @module 책임: 달마다 실제 낙찰과 고른 방식 값이면 낙찰을 두 막대로 나란히 그린다. 숫자가 막대 폭보다 길면 막대 위 두 줄로 옮기고, 자리가 낮으면(휴대폰) 표에
 * 자리를 내주고 사라진다(`missed.css`).
 */
import type { ValueMethod } from '@eatbid/contracts/api/v1/me';

import { LegendMark, TileLegend } from '@/shared/ui/expand-board/tile-face';
import { FlowText } from '@/shared/ui/flow-number';
import { ColumnBar } from '@/shared/ui/grow-bar';

import { METHOD_COPY, pairDigits, type PairBar } from '../utils/present-methods';
import './missed.css';

const MINE = 'bg-tile-won';
const REPLAY = 'bg-tile-mark';

function Bar({ count, share, mark }: PairBar['mine'] & { readonly mark: string }) {
  return (
    <ColumnBar
      share={share}
      className='h-full min-w-0 [--over:var(--pair-over)]'
      barClassName={mark}
    >
      <span data-slot='pair-over'>
        <FlowText>{String(count)}</FlowText>
      </span>
    </ColumnBar>
  );
}

function StackedCount({ count, mark }: { readonly count: number; readonly mark: string }) {
  return (
    <span className='flex items-center justify-center gap-(--pair-dot-gap)'>
      <span className={`size-(--pair-dot) rounded-xs ${mark}`} />
      <FlowText>{String(count)}</FlowText>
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
  const { name, note } = METHOD_COPY[method];
  return (
    <div data-slot='pair-bars' data-digits={pairDigits(bars)}>
      <TileLegend>
        <LegendMark className={MINE}>내 낙찰</LegendMark>
        <LegendMark className={REPLAY}>{name} 값이면</LegendMark>
        <span data-slot='picked-note' className='font-medium text-tile-sub'>
          {note}
        </span>
      </TileLegend>
      <ol className='flex min-h-0 flex-1 gap-1 text-center text-table leading-tight font-bold tabular-nums'>
        {bars.map(({ month, label, mine, method: replay }) => (
          <li key={month} className='flex min-w-0 flex-1 flex-col'>
            <span className='sr-only'>
              {label} 내 낙찰 {mine.count}건, {name} 값이면 {replay.count}건
            </span>
            <span aria-hidden data-slot='pair-stack'>
              <StackedCount count={mine.count} mark={MINE} />
              <StackedCount count={replay.count} mark={REPLAY} />
            </span>
            <span aria-hidden className='flex min-h-0 flex-1 gap-0.5'>
              <Bar {...mine} mark={MINE} />
              <Bar {...replay} mark={REPLAY} />
            </span>
            <span
              aria-hidden
              data-slot='pair-month'
              className='pt-0.5 font-medium tracking-tight whitespace-nowrap text-tile-sub'
            >
              {label}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
