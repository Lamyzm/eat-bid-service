/**
 * @module 책임: 펼친 놓쳤지만 칸의 그림 — 달마다 내 낙찰과 eatbid 추천이면 낙찰을 두 막대로 나란히 — 을 그린다. 달을 짚거나 누르면 범례의 두 건수가 그달 것으로
 * 바뀌고 나머지 달은 옅어진다. 막대 위의 숫자는 자리가 넉넉할 때만 선다(`missed.css`).
 */
'use client';

import { useState } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { LegendMark, TileLegend } from '@/shared/ui/expand-board/tile-face';
import { FlowText } from '@/shared/ui/flow-number';
import { ColumnBar } from '@/shared/ui/grow-bar';
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group';

import {
  EATBID_NAME,
  pairBars,
  pairDigits,
  type PairBar,
  type ReplayWins
} from '../utils/present-missed';
import './missed.css';

const MINE = 'bg-tile-won';
const EATBID = 'bg-tile-mark';

export function PairBars({ wins: { figures, months } }: { readonly wins: ReplayWins }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [pointed, setPointed] = useState<string | null>(null);
  const bars = pairBars(months);
  const shown = bars.find(({ month }) => month === (pointed ?? picked));
  return (
    <div data-slot='pair-bars' data-digits={pairDigits(bars)}>
      <TileLegend>
        <LegendMark className={MINE}>
          내 낙찰{' '}
          <b>
            <FlowText>{formatCount(shown?.mine.count ?? figures.won)}</FlowText>
          </b>
        </LegendMark>
        <LegendMark className={EATBID}>
          {EATBID_NAME}{' '}
          <b>
            <FlowText>{formatCount(shown?.eatbid.count ?? figures.replayWon)}</FlowText>
          </b>
        </LegendMark>
        <span data-slot='pair-period'>{shown?.label ?? '최근 1년'}</span>
      </TileLegend>
      <ToggleGroup
        aria-label='달마다 낙찰 건수'
        spacing={1}
        className='min-h-0 w-full flex-1 items-stretch'
        value={picked === null ? [] : [picked]}
        onValueChange={([next]) => setPicked(next ?? null)}
        onPointerLeave={() => setPointed(null)}
      >
        {bars.map((bar) => (
          <MonthPair
            key={bar.month}
            bar={bar}
            look={shown === undefined ? 'plain' : shown === bar ? 'shown' : 'faded'}
            onPoint={() => setPointed(bar.month)}
          />
        ))}
      </ToggleGroup>
    </div>
  );
}

function MonthPair({
  bar: { month, label, mine, eatbid },
  look,
  onPoint
}: {
  readonly bar: PairBar;
  /** 한 달을 보고 있으면 그달은 `shown`, 나머지는 `faded`다. */
  readonly look: 'plain' | 'shown' | 'faded';
  readonly onPoint: () => void;
}) {
  return (
    <ToggleGroupItem
      value={month}
      data-shown={look === 'shown' || undefined}
      data-faded={look === 'faded' || undefined}
      aria-label={`${label} 내 낙찰 ${formatCount(mine.count)}, ${EATBID_NAME} ${formatCount(eatbid.count)}`}
      // 손가락은 누르면 고른 달이 남는다. 짚은 달은 마우스만 만든다 — 손을 뗀 뒤에도 남지 않게.
      onPointerEnter={({ pointerType }) => {
        if (pointerType === 'mouse') onPoint();
      }}
      className='h-auto min-w-0 flex-1 shrink cursor-pointer flex-col items-stretch gap-0 rounded-badge px-0 text-table leading-tight text-tile-ink tabular-nums hover:bg-transparent hover:text-tile-ink focus-visible:border-transparent focus-visible:ring-2 focus-visible:ring-brand aria-pressed:bg-transparent'
    >
      <span
        aria-hidden
        className={cn(
          'flex min-h-0 flex-1 justify-center gap-0.75',
          look === 'faded' && 'opacity-35'
        )}
      >
        <Bar {...mine} mark={MINE} />
        <Bar {...eatbid} mark={EATBID} />
      </span>
      <span
        aria-hidden
        data-slot='pair-month'
        className='pt-1 font-medium tracking-tight text-tile-sub'
      >
        {label}
      </span>
    </ToggleGroupItem>
  );
}

function Bar({ count, share, mark }: PairBar['mine'] & { readonly mark: string }) {
  return (
    <ColumnBar
      share={share}
      className='h-full w-[42%] max-w-6.5 min-w-0 flex-none [--over:var(--pair-over)]'
      barClassName={mark}
    >
      <span data-slot='pair-over'>
        <FlowText>{String(count)}</FlowText>
      </span>
    </ColumnBar>
  );
}
