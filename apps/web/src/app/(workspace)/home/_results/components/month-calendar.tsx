/** @module 책임: 한 달의 개찰 날을 달력으로 그리고 하루를 고르게 한다. 새 결과가 있는 날에는 닫을 때까지 점을 찍는다. 개찰이 없던 날은 테두리만 남고 눌리지 않으며, 못 읽은 날은 날짜만 선다. */
'use client';

import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { FlowText } from '@/shared/ui/flow-number';
import { PickedMark, useMarkTrail, type MarkTrail } from '@/shared/ui/picked-mark';

import { dayTitle } from '@/app/(workspace)/home/_utils/kst-text';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';
import type { CalendarDay, CalendarMonth } from '../utils/calendar';
import { figuresSummary, openedCount, type ResultFigures } from '../utils/month-results';
import {
  newCountText,
  newResultsOfDay,
  type NewCount,
  type NewResults
} from '../utils/new-results';
import { NewDot } from './new-badge';
import './results.css';

export function MonthCalendar({
  calendar,
  read,
  picked,
  fresh,
  onPick
}: {
  readonly calendar: CalendarMonth;
  readonly read: ReadState<unknown>['kind'];
  readonly picked: string | null;
  readonly fresh: NewResults | null;
  readonly onPick: (day: string) => void;
}) {
  const known = read === 'ready';
  const mark = useMarkTrail();
  // 개찰이 없던 주는 낮게 선다(높이는 `results.css`). 다 읽기 전에는 모든 주를 넉넉하게 둔다 — 지난달은 거의 모든 주에 개찰이 있어, 다 읽은 뒤에도 줄이
  // 움직이지 않는다.
  const rows = calendar.weeks.map((week) =>
    !known || week.busy ? 'var(--busy-row)' : 'var(--quiet-row)'
  );
  return (
    <div
      data-slot='month-calendar'
      aria-busy={read === 'pending'}
      className='grid min-h-0 flex-1'
      style={{
        gridTemplateColumns: `repeat(${calendar.heads.length}, minmax(0, 1fr))`,
        gridTemplateRows: `var(--head-row) ${rows.join(' ')}`
      }}
    >
      {calendar.heads.map((head) => (
        <span
          key={head}
          className='text-center text-table leading-none font-semibold text-tile-sub'
        >
          {head}
        </span>
      ))}
      {calendar.weeks.flatMap((week, row) =>
        week.days.map((entry, column) => {
          // oxlint-disable-next-line react/no-array-index-key -- 이 달이 아닌 빈칸은 자리 말고 이름이 없다.
          if (entry === null) return <span key={`${row}-${column}`} />;
          if (!known) return <UnreadDay key={entry.day} date={entry.date} />;
          return (
            <DayCell
              key={entry.day}
              entry={entry}
              picked={entry.day === picked}
              mark={mark}
              news={newResultsOfDay(fresh, entry.day)}
              onPick={onPick}
            />
          );
        })
      )}
    </div>
  );
}

/** 아직 못 읽은 날이다. 개찰이 없던 날의 테두리도 그리지 않는다 — 있었는지 없었는지 모른다. */
function UnreadDay({ date }: Pick<CalendarDay, 'date'>) {
  return (
    <div data-slot='calendar-day' className='min-w-0'>
      <div data-slot='calendar-day-body'>
        <span data-slot='calendar-day-date' className='font-semibold text-tile-sub tabular-nums'>
          {date}
        </span>
      </div>
    </div>
  );
}

/** 달력 단추를 읽어 줄 이름이다: `12월 3일 목요일 개찰 5건, 낙찰 2건, 새 결과 1건`. */
function dayName(day: string, figures: ResultFigures | null, news: NewCount | null): string {
  if (figures === null) return dayTitle(day);
  const opened = openedCount(figures);
  const parts = [
    opened === 0
      ? figuresSummary(figures)
      : `개찰 ${formatCount(opened)}, 낙찰 ${formatCount(figures.won)}`,
    ...(news === null ? [] : [newCountText(news)])
  ];
  return `${dayTitle(day)} ${parts.join(', ')}`;
}

function DayCell({
  entry: { day, date, figures },
  picked,
  mark,
  news,
  onPick
}: {
  readonly entry: CalendarDay;
  readonly picked: boolean;
  /** 고른 날의 테두리가 날 사이를 미끄러질 때 이어받는 앞자리다. */
  readonly mark: MarkTrail;
  readonly news: NewCount | null;
  readonly onPick: (day: string) => void;
}) {
  return (
    <Button
      data-slot='calendar-day'
      variant='ghost'
      interaction='quiet'
      aria-pressed={picked}
      aria-label={dayName(day, figures, news)}
      disabled={figures === null}
      onClick={() => onPick(day)}
      className={cn(
        'relative block h-auto w-auto min-w-0 border-0 bg-panel p-0 text-ink-1 tabular-nums hover:bg-panel hover:ring-2 hover:ring-tile-line hover:ring-inset focus-visible:ring-0 focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-brand focus-visible:outline-solid disabled:bg-transparent disabled:opacity-100 disabled:ring-1 disabled:ring-tile-line disabled:ring-inset',
        // 테두리가 미끄러져 오는 동안 이웃 날에 가리지 않게 고른 날을 위에 둔다.
        picked && 'z-1 hover:ring-0'
      )}
    >
      {picked ? (
        <PickedMark trail={mark} className='rounded-[inherit] ring-3 ring-ink-1 ring-inset' />
      ) : null}
      <span data-slot='calendar-day-body'>
        <span data-slot='calendar-day-date' className='font-semibold text-tile-sub'>
          <span className='inline-flex items-center gap-1'>
            {date}
            {news === null ? null : (
              <>
                <NewDot slot='calendar-day-dot' />
                <span data-slot='calendar-day-news' className='text-brand-strong'>
                  {newCountText(news)}
                </span>
              </>
            )}
          </span>
          {figures === null || figures.won === 0 ? null : (
            <span data-slot='calendar-day-won' className='font-bold text-caution'>
              <FlowText>{`낙찰 ${groupDigits(figures.won)}`}</FlowText>
            </span>
          )}
        </span>
        {figures === null ? null : <DayFigures figures={figures} fresh={news !== null} />}
      </span>
    </Button>
  );
}

/** 그날의 건수와 결과 비율이다. 결과가 정해진 공고가 하나도 없으면 넣은 공고 수를 흐리게 쓰고, 자리가 넉넉할 때 어떤 상태인지 글로 말한다. */
function DayFigures({
  figures,
  fresh
}: {
  readonly figures: ResultFigures;
  readonly fresh: boolean;
}) {
  const opened = openedCount(figures);
  return (
    <>
      <span
        data-slot='calendar-day-count'
        className={cn(
          'flex items-center justify-between font-extrabold tracking-tight',
          opened === 0 && 'text-ink-3'
        )}
      >
        <FlowText>{formatCount(opened === 0 ? figures.entered : opened)}</FlowText>
        {fresh ? <NewDot slot='calendar-day-count-dot' /> : null}
      </span>
      {opened === 0 ? (
        <span data-slot='calendar-day-state' className='truncate text-table font-medium text-ink-3'>
          {figuresSummary(figures)}
        </span>
      ) : (
        <ResultMix figures={figures} />
      )}
    </>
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
