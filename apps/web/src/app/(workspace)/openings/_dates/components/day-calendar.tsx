/**
 * @module 책임: 개찰일 달력의 펼침이다. 날마다 고른 지역의 공고 수를 함께 보이고, 공고가 없는 날은 누를 수 없다. 공용 `Calendar`는 날 안에 건수를 담지 못해 쓰지
 * 않는다.
 */
'use client';

import { useMemo, useRef, useState, type KeyboardEvent } from 'react';

import { dayTitle, monthTitle, shiftMonth } from '@/shared/lib/kst-text';
import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';

import {
  dayAfterKey,
  dayInMonth,
  monthOf,
  monthWeeks,
  openDaysOf,
  type CalendarDay
} from '../utils/calendar';

/** Tab이 서는 날이다. 보는 날이고, 그날 공고가 없으면 그 달의 다른 날이다. */
const TAB_STOP = '[data-day][tabindex="0"]';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'] as const;

export interface DayCalendarProps {
  readonly day: string;
  /** 개찰이 있는 날들이다. 이른 날부터이고, 고른 지역의 공고는 0건일 수 있다. */
  readonly days: readonly CalendarDay[];
  readonly from: string;
  readonly today: string;
  readonly onDay: (day: string) => void;
}

export function DayCalendar(props: DayCalendarProps) {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  return (
    <Popover modal open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        appearance='plain'
        aria-label='달력'
        render={<Button variant='ghost' size='icon' className='rounded-full text-ink-2' />}
      >
        <Icons.calendar aria-hidden />
      </PopoverTrigger>
      <PopoverContent
        ref={panel}
        variant='kit'
        // 열면 보는 날에 초점이 선다. 바로 화살표로 날을 옮길 수 있다.
        initialFocus={() => panel.current?.querySelector<HTMLElement>(TAB_STOP) ?? true}
        aria-label='개찰일 고르기'
        className='max-h-(--available-height) w-89 max-w-(--available-width) p-3'
      >
        <MonthPanel
          {...props}
          onDay={(day) => {
            setOpen(false);
            props.onDay(day);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

function MonthPanel({ day, days, from, today, onDay }: DayCalendarProps) {
  const [month, setMonth] = useState(() => monthOf(day));
  const [focused, setFocused] = useState(day);
  const grid = useRef<HTMLTableElement>(null);
  const counts = useMemo(() => new Map(days.map((entry) => [entry.day, entry.count])), [days]);
  const open = useMemo(() => openDaysOf(days), [days]);
  // 받은 기간 밖의 날은 0건이 아니라 모르는 날이다.
  const countOf = (cell: string) => (cell < from || cell > today ? null : (counts.get(cell) ?? 0));
  // Tab은 달마다 한 칸에만 선다. 나머지는 화살표로 옮긴다.
  const stop =
    monthOf(focused) === month && open.isOpen(focused) ? focused : dayInMonth(month, open.days);

  function moveFocus(next: string) {
    setFocused(next);
    setMonth(monthOf(next));
    // 달이 바뀌면 칸이 새로 그려진 뒤에 초점을 옮긴다.
    requestAnimationFrame(() =>
      grid.current?.querySelector<HTMLElement>(`[data-day="${next}"]`)?.focus()
    );
  }

  return (
    <>
      <div className='flex h-10 items-center justify-between'>
        <MonthButton
          label='이전 달'
          disabled={month <= monthOf(from)}
          onClick={() => setMonth(shiftMonth(month, -1))}
        >
          <Icons.chevronLeft aria-hidden />
        </MonthButton>
        <p aria-live='polite' className='text-subhead font-bold text-ink-1 tabular-nums'>
          {monthTitle(month)}
        </p>
        <MonthButton
          label='다음 달'
          disabled={month >= monthOf(today)}
          onClick={() => setMonth(shiftMonth(month, 1))}
        >
          <Icons.chevronRight aria-hidden />
        </MonthButton>
      </div>
      <table
        ref={grid}
        aria-label={`${monthTitle(month)} 개찰일`}
        className='w-full table-fixed border-separate border-spacing-0.5 text-center'
      >
        <thead>
          <tr>
            {WEEKDAYS.map((weekday) => (
              <th key={weekday} scope='col' className='h-7 text-table font-medium text-ink-3'>
                {weekday}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthWeeks(month).map((week, row) => (
            // 줄은 자리로만 센다. 달을 넘겨도 줄 수가 같다.
            <tr key={row}>
              {week.map((cell, column) => (
                <td key={column} className='h-11 p-0'>
                  {cell === null ? null : (
                    <DayButton
                      day={cell}
                      count={countOf(cell)}
                      current={cell === day}
                      tabStop={cell === stop}
                      onPick={onDay}
                      onKeyDown={(event) => {
                        const next = dayAfterKey(event.key, cell, open);
                        if (next === null) return;
                        event.preventDefault();
                        moveFocus(next);
                      }}
                    />
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function DayButton({
  day,
  count,
  current,
  tabStop,
  onPick,
  onKeyDown
}: {
  readonly day: string;
  /** 앞으로 올 날처럼 건수를 모르면 null이다. */
  readonly count: number | null;
  readonly current: boolean;
  readonly tabStop: boolean;
  readonly onPick: (day: string) => void;
  readonly onKeyDown: (event: KeyboardEvent) => void;
}) {
  return (
    <Button
      variant='ghost'
      interaction='quiet'
      data-day={day}
      aria-label={count === null ? dayTitle(day) : `${dayTitle(day)}, 공고 ${formatCount(count)}`}
      aria-current={current ? 'date' : undefined}
      tabIndex={tabStop ? 0 : -1}
      disabled={!count}
      onClick={() => onPick(day)}
      onKeyDown={onKeyDown}
      className='h-11 w-full flex-col gap-0 rounded-cta p-0 text-control leading-tight font-semibold text-ink-1 tabular-nums aria-[current=date]:bg-ink-1 aria-[current=date]:text-panel'
    >
      {Number(day.slice(8))}
      <span className='text-table font-medium text-ink-2 group-aria-[current=date]/button:text-panel'>
        {count ? groupDigits(count) : '\u00a0'}
      </span>
    </Button>
  );
}

function MonthButton({
  label,
  disabled,
  onClick,
  children
}: {
  readonly label: string;
  readonly disabled: boolean;
  readonly onClick: () => void;
  readonly children: React.ReactNode;
}) {
  return (
    <Button
      variant='ghost'
      size='icon'
      className='rounded-full text-ink-2 disabled:opacity-35'
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}
