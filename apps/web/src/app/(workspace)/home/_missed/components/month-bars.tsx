/**
 * @module 책임: 기본 칸의 달마다 막대와, 아직 숫자가 없을 때의 옅은 막대를 그린다. 막대 높이는 자리 높이의 비율이라 칸 크기를 따르고, 열두 달 건수가 다 서지 못하는
 * 폭에서는 `missed-face.css`가 몇 달만 남긴다.
 */
import { cn } from '@/shared/lib/cn';
import { TilePick } from '@/shared/ui/expand-board/tile-pick';
import { FlowText } from '@/shared/ui/flow-number';
import { ColumnBar } from '@/shared/ui/grow-bar';

import { widestDigits, type MonthBar } from '../utils/present-missed';
import './missed-face.css';

const BARS = 'flex h-[min(100%,16rem)] gap-[1%]';
/** 막대보다 넓은 글은 줄을 바꾸지 않고 양옆으로 고르게 나온다. 한 자리씩 쪼개지면 다른 수로 읽힌다. */
const TEXT = 'flex justify-center leading-tight whitespace-nowrap';
const GHOST = [0.4, 0.55, 0.45, 0.7, 0.6, 0.8, 0.5, 0.65, 0.75, 0.55, 0.85, 0.7] as const;

/** 막대 위 건수 한 줄과 아래 달 이름 한 줄의 높이다. */
const TEXTS = '2.0625rem';

export function MonthBars({
  bars,
  onPick
}: {
  readonly bars: readonly MonthBar[];
  readonly onPick: (month: string) => void;
}) {
  return (
    <ol
      aria-label='달마다 건수'
      data-slot='month-bars'
      data-digits={widestDigits(bars.map(({ count }) => count))}
      className={cn(BARS, 'font-bold tabular-nums')}
    >
      {bars.map(({ month, label, count, isCounted, share, everyOther, landmark }) => (
        <li key={month} className='relative flex min-w-0 flex-1 flex-col'>
          <span className='sr-only'>
            {label}월 {isCounted ? count : '비교한 공고 없음'}
          </span>
          {/* 두 글을 뺀 높이에 막대가 선다. */}
          <ColumnBar
            share={share}
            className='leading-tight [--over:calc(2.0625rem-1lh)]'
            barClassName='bg-tile-mark'
          >
            <span
              aria-hidden
              data-slot='month-count'
              data-every-other={everyOther || undefined}
              data-landmark={landmark || undefined}
              className={TEXT}
            >
              {count === 0 ? null : <FlowText>{String(count)}</FlowText>}
            </span>
          </ColumnBar>
          <span
            aria-hidden
            data-slot='month-label'
            data-every-other={everyOther || undefined}
            className={cn(TEXT, 'font-medium tracking-tight text-tile-sub')}
          >
            {label}
          </span>
          {/* 건수와 막대, 달 이름까지만 덮는다. 낮은 막대 위의 빈 자리와 비교한 공고가 없는 달을 누르면 칸만 열린다. */}
          {isCounted ? (
            <TilePick
              className='top-auto'
              style={{ height: `calc((100% - ${TEXTS}) * ${share} + ${TEXTS})` }}
              onPick={() => onPick(month)}
            />
          ) : null}
        </li>
      ))}
    </ol>
  );
}

export function GhostBars() {
  return (
    <div aria-hidden className={cn(BARS, 'items-end')}>
      {GHOST.map((share, index) => (
        <span
          // oxlint-disable-next-line react/no-array-index-key -- 자리만 채우는 그림이라 차례가 전부다.
          key={index}
          className='flex-1 rounded-t-badge bg-tile-line'
          style={{ height: `${share * 100}%` }}
        />
      ))}
    </div>
  );
}
