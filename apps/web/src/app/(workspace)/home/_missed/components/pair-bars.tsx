/**
 * @module 책임: 펼친 놓쳤지만 칸의 그림 — 달마다 내 낙찰과 eatbid 추천이면 낙찰을 두 막대로 나란히 — 을 그린다. 달을 짚으면 범례의 두 건수가 그달 것으로 바뀌고
 * 나머지 달은 옅어진다. 누르면 그달을 고른다. 막대 위의 숫자는 자리가 넉넉할 때만 선다(`missed.css`).
 */
'use client';

import { useState } from 'react';

import { PairLanes } from '@/entities/value-method/components/pair-lanes';
import { monthPairs, type MonthPair } from '@/entities/value-method/utils/month-pairs';
import { RECOMMENDED_NAME } from '@/entities/value-method/utils/recommended-name';
import { formatCount } from '@/shared/lib/number-format';
import { LegendMark, TileLegend } from '@/shared/ui/expand-board/tile-face';
import { FlowText } from '@/shared/ui/flow-number';
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group';

import { pairDigits, type ReplayWins } from '../utils/present-missed';

const MARKS = ['bg-tile-won', 'bg-tile-mark'] as const;

export function PairBars({
  wins: { figures, months },
  picked,
  onPick
}: {
  readonly wins: ReplayWins;
  /** 고른 달(`2026-10`)이다. 고르지 않았으면 null이다. */
  readonly picked: string | null;
  readonly onPick: (month: string | null) => void;
}) {
  const [pointed, setPointed] = useState<string | null>(null);
  const pairs = monthPairs(months);
  const shown = pairs.find(
    ({ month, counted }) => counted !== null && month === (pointed ?? picked)
  );
  return (
    <div data-slot='pair-bars' data-digits={pairDigits(pairs)}>
      <TileLegend>
        <LegendMark className={MARKS[0]}>
          내 낙찰{' '}
          <b>
            <FlowText>{formatCount(shown?.counted?.actual.count ?? figures.won)}</FlowText>
          </b>
        </LegendMark>
        <LegendMark className={MARKS[1]}>
          {RECOMMENDED_NAME}{' '}
          <b>
            <FlowText>{formatCount(shown?.counted?.replay.count ?? figures.replayWon)}</FlowText>
          </b>
        </LegendMark>
        <span data-slot='pair-period'>{shown?.label ?? '최근 1년'}</span>
      </TileLegend>
      <ToggleGroup
        aria-label='달마다 낙찰 건수'
        spacing={1}
        className='min-h-0 w-full flex-1 items-stretch'
        value={picked === null ? [] : [picked]}
        onValueChange={([next]) => onPick(next ?? null)}
        onPointerLeave={() => setPointed(null)}
      >
        {pairs.map((pair) => (
          <Month
            key={pair.month}
            pair={pair}
            look={shown === undefined ? 'plain' : shown === pair ? 'shown' : 'faded'}
            onPoint={() => setPointed(pair.counted === null ? null : pair.month)}
          />
        ))}
      </ToggleGroup>
    </div>
  );
}

function Month({
  pair: { month, label, counted },
  look,
  onPoint
}: {
  readonly pair: MonthPair;
  /** 한 달을 보고 있으면 그달은 `shown`, 나머지는 `faded`다. */
  readonly look: 'plain' | 'shown' | 'faded';
  readonly onPoint: () => void;
}) {
  return (
    <ToggleGroupItem
      value={month}
      disabled={counted === null}
      data-shown={look === 'shown' || undefined}
      data-faded={look === 'faded' || undefined}
      aria-label={
        counted === null
          ? `${label} 비교한 공고 없음`
          : `${label} 내 낙찰 ${formatCount(counted.actual.count)}, ${RECOMMENDED_NAME} ${formatCount(counted.replay.count)}`
      }
      // 손가락은 누르면 고른 달이 남는다. 짚은 달은 마우스만 만든다 — 손을 뗀 뒤에도 남지 않게. `enter`가 아니라 `move`로 받는다. 칸이 펼쳐지며 막대가
      // 가만히 있는 마우스 아래로 들어와도 `enter`는 오고, 그러면 아무것도 하지 않았는데 범례가 바뀌어 옆 글이 밀린다(#1577).
      onPointerMove={({ pointerType }) => {
        if (pointerType === 'mouse') onPoint();
      }}
      className='h-auto min-w-0 flex-1 shrink cursor-pointer flex-col items-stretch gap-0 rounded-badge px-0 text-table leading-tight text-tile-ink tabular-nums hover:bg-transparent hover:text-tile-ink focus-visible:border-transparent focus-visible:ring-2 focus-visible:ring-brand disabled:pointer-events-auto disabled:cursor-default disabled:opacity-100 aria-pressed:bg-transparent'
    >
      {counted === null ? (
        <span aria-hidden className='flex flex-1 items-end justify-center pb-0.5 text-tile-sub'>
          –
        </span>
      ) : (
        <PairLanes
          counted={counted}
          marks={MARKS}
          className={look === 'faded' ? 'opacity-35' : undefined}
          over={CountOver}
        />
      )}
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

function CountOver({ count }: { readonly count: number }) {
  return (
    <span data-slot='pair-over'>
      <FlowText>{String(count)}</FlowText>
    </span>
  );
}
