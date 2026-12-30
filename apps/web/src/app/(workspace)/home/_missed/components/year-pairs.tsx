/**
 * @module 책임: 접은 칸의 달마다 쌍 막대(내 낙찰, eatbid 값의 낙찰)와, 아직 견줄 것이 없을 때의 옅은 쌍 막대를 그린다. 달을 짚으면 그달을 알리고 누르면 그달을
 * 고른 채 칸을 연다.
 */
import type { MonthPair } from '@/entities/value-method/utils/month-pairs';
import { TilePick } from '@/shared/ui/expand-board/tile-pick';

import { shiftMonth } from '@/app/(workspace)/home/_utils/kst-text';
import { pairDigits, pairText, pointByMouse } from '../utils/present-missed';
import { MonthBars, MonthLabel, YearChart } from './year-chart';

export function YearPairs({
  pairs,
  pointed,
  onPoint,
  onPick
}: {
  readonly pairs: readonly MonthPair[];
  /** 짚은 달이다. */
  readonly pointed: string | null;
  readonly onPoint: (month: string | null) => void;
  readonly onPick: (month: string) => void;
}) {
  return (
    <YearChart>
      <ol
        aria-label='달마다 낙찰 건수'
        data-slot='year-pairs'
        data-digits={pairDigits(pairs)}
        onPointerLeave={() => onPoint(null)}
      >
        {pairs.map((pair) => (
          <li
            key={pair.month}
            data-slot='year-month'
            data-pointed={pair.month === pointed || undefined}
            onPointerEnter={pointByMouse(pair, onPoint)}
          >
            <span className='sr-only'>{pairText(pair)}</span>
            {pair.counted === null ? (
              <span className='flex-1' />
            ) : (
              <MonthBars counted={pair.counted} />
            )}
            <MonthLabel month={pair.month} />
            {pair.counted === null ? null : <TilePick onPick={() => onPick(pair.month)} />}
          </li>
        ))}
      </ol>
    </YearChart>
  );
}

/** 높이에는 뜻이 없다. 두 막대의 높이가 같아 어느 쪽이 많다고 말하지 않는다. */
const GHOST_HEIGHTS = [24, 29, 50, 53, 50, 43, 21, 30, 64, 58, 59, 61];

/** 막대가 설 자리를 옅게 그린다. @param month 이번 달이다. 마지막 막대가 이번 달이다. */
export function GhostPairs({ month }: { readonly month: string }) {
  return (
    <YearChart>
      <ol aria-hidden data-slot='year-pairs'>
        {GHOST_HEIGHTS.map((height, index) => {
          const barMonth = shiftMonth(month, index + 1 - GHOST_HEIGHTS.length);
          return (
            <li key={barMonth} data-slot='year-month'>
              <span className='flex min-h-0 flex-1 items-end justify-center gap-0.75'>
                <GhostBar height={height} />
                <GhostBar height={height} />
              </span>
              <MonthLabel month={barMonth} />
            </li>
          );
        })}
      </ol>
    </YearChart>
  );
}

function GhostBar({ height }: { readonly height: number }) {
  return (
    <span
      className='w-[36%] max-w-7.5 rounded-t-badge bg-tile-track'
      style={{ height: `${height}%` }}
    />
  );
}
