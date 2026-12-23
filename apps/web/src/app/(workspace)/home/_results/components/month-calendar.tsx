/** @module 책임: 한 달의 개찰 날을 달력으로 그리고 하루를 고르게 한다. 개찰이 없던 날은 테두리만 남고 눌리지 않는다. */
'use client';

import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';

import { dayTitle } from '@/app/(workspace)/home/_utils/kst-text';
import type { CalendarDay, CalendarMonth } from '../utils/calendar';
import { openedCount, type ResultFigures } from '../utils/month-results';
import './results.css';

/** 개찰이 없던 주는 낮게, 있던 주는 넉넉하게 선다. 자리가 모자라면 함께 줄어 달력이 넘치지 않는다. */
const BUSY_ROW = 'minmax(0, 6.75rem)';
const QUIET_ROW = 'minmax(0, 2.125rem)';

export function MonthCalendar({
  calendar,
  loading,
  picked,
  onPick
}: {
  readonly calendar: CalendarMonth;
  readonly loading: boolean;
  readonly picked: string | null;
  readonly onPick: (day: string) => void;
}) {
  // 읽는 동안에는 모든 주를 넉넉하게 둔다. 지난달은 거의 모든 주에 개찰이 있어, 다 읽은 뒤에도 줄이 움직이지 않는다.
  const rows = calendar.weeks.map((week) => (loading || week.busy ? BUSY_ROW : QUIET_ROW));
  return (
    <div
      aria-busy={loading}
      className='grid min-h-0 flex-1 gap-1.5 lg:gap-1.75'
      style={{
        gridTemplateColumns: `repeat(${calendar.heads.length}, minmax(0, 1fr))`,
        gridTemplateRows: `1.25rem ${rows.join(' ')}`
      }}
    >
      {calendar.heads.map((head) => (
        <span key={head} className='text-center text-table font-semibold text-tile-sub'>
          {head}
        </span>
      ))}
      {calendar.weeks.flatMap((week, row) =>
        week.days.map((entry, column) =>
          entry === null ? (
            // oxlint-disable-next-line react/no-array-index-key -- 이 달이 아닌 빈칸은 자리 말고 이름이 없다.
            <span key={`${row}-${column}`} />
          ) : (
            <DayCell key={entry.day} entry={entry} picked={entry.day === picked} onPick={onPick} />
          )
        )
      )}
    </div>
  );
}

function DayCell({
  entry: { day, date, figures },
  picked,
  onPick
}: {
  readonly entry: CalendarDay;
  readonly picked: boolean;
  readonly onPick: (day: string) => void;
}) {
  const opened = figures === null ? 0 : openedCount(figures);
  const name =
    figures === null
      ? dayTitle(day)
      : `${dayTitle(day)} 개찰 ${formatCount(opened)}, 낙찰 ${formatCount(figures.won)}`;
  return (
    <Button
      data-slot='calendar-day'
      variant='ghost'
      interaction='quiet'
      aria-pressed={picked}
      aria-label={name}
      disabled={figures === null}
      onClick={() => onPick(day)}
      className={cn(
        'relative block h-auto w-auto min-w-0 border-0 bg-panel p-0 text-ink-1 tabular-nums hover:bg-panel hover:ring-2 hover:ring-tile-line hover:ring-inset focus-visible:ring-0 focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-brand disabled:bg-transparent disabled:opacity-100 disabled:ring-1 disabled:ring-tile-line disabled:ring-inset',
        picked && 'ring-3 ring-ink-1 ring-inset hover:ring-3 hover:ring-ink-1'
      )}
    >
      <span data-slot='calendar-day-body'>
        <span data-slot='calendar-day-date' className='font-semibold text-tile-sub'>
          {date}
          {figures === null || figures.won === 0 ? null : (
            <span data-slot='calendar-day-won' className='font-bold text-caution'>
              낙찰 {groupDigits(figures.won)}
            </span>
          )}
        </span>
        {figures === null ? null : (
          <>
            <span data-slot='calendar-day-count' className='font-extrabold tracking-tight'>
              {formatCount(opened)}
            </span>
            <ResultMix figures={figures} />
          </>
        )}
      </span>
    </Button>
  );
}

/** 그날 결과의 비율이다. 건수는 이름표와 오른쪽 자료 판이 말한다. */
function ResultMix({ figures }: { readonly figures: ResultFigures }) {
  const parts = [
    { key: 'won', count: figures.won, className: 'bg-tile-won' },
    { key: 'above', count: figures.aboveFloor, className: 'bg-tile-mark' },
    { key: 'below', count: figures.belowFloor, className: 'bg-tile-track' }
  ];
  return (
    <span data-slot='calendar-day-mix'>
      {parts.map(({ key, count, className }) =>
        count === 0 ? null : (
          <span key={key} className={cn('rounded-full', className)} style={{ flex: count }} />
        )
      )}
    </span>
  );
}
