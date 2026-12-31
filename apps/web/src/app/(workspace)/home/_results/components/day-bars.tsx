/** @module 책임: 접은 이번 달 칸의 날짜마다 낙찰 막대와, 아직 셀 것이 없을 때의 옅은 바닥 줄을 그린다. 막대 폭에 숫자가 서지 못하면 `day-bars.css`가 숫자를 뺀다. */
import { TilePick } from '@/shared/ui/expand-board/tile-pick';
import { FlowText } from '@/shared/ui/flow-number';
import { ColumnBar } from '@/shared/ui/grow-bar';

import { daysOfMonth } from '@/app/(workspace)/home/_utils/kst-text';
import { dayBarsText, type DayBar } from '../utils/day-bars';
import './day-bars.css';

export function DayBars({
  bars,
  onPick
}: {
  readonly bars: readonly DayBar[];
  readonly onPick: (day: string) => void;
}) {
  const text = dayBarsText(bars);
  return (
    <>
      {text === null ? null : <p className='sr-only'>날짜별 낙찰: {text}</p>}
      <ol aria-hidden data-slot='day-bars'>
        {bars.map(({ day, date, won, share }) => (
          <li key={day}>
            {won === null ? (
              <span className='flex-1' />
            ) : (
              <ColumnBar share={share} barClassName={won === 0 ? 'bg-tile-track' : 'bg-tile-won'}>
                {won === 0 ? null : (
                  <span data-slot='day-count'>
                    <FlowText>{String(won)}</FlowText>
                  </span>
                )}
              </ColumnBar>
            )}
            <span data-slot='day-label'>{date}일</span>
            <TilePick onPick={() => onPick(day)} />
          </li>
        ))}
      </ol>
    </>
  );
}

/** 한 달에 개찰이 있는 날과 비슷한 수다. */
const GHOST_DAYS = 20;

/** 막대가 설 바닥 줄이다. @param month 이번 달이다. */
export function GhostDays({ month }: { readonly month: string }) {
  return (
    <ol aria-hidden data-slot='day-bars' data-ghost>
      {Array.from({ length: GHOST_DAYS }, (_, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- 자리만 채우는 그림이라 차례가 전부다.
        <li key={index}>
          <span className='mt-auto h-0.75 flex-none rounded-full bg-tile-track' />
          <span data-slot='day-label'>{index === 0 ? 1 : daysOfMonth(month).length}일</span>
        </li>
      ))}
    </ol>
  );
}
