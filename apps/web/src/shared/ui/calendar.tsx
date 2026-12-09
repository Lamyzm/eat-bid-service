/**
 * @module 책임: KST 달력 날짜(`Temporal.PlainDate`) 하나를 고르는 한 달 격자 Calendar의 시각·키보드 이동·접근성을 소유한다.
 *
 * shadcn Calendar의 모양을 따르되 react-day-picker를 쓰지 않는다. 그 부품은 JS `Date`로만 날짜를 주고받는데, 이 저장소는 `Date`를
 * 계층 경계에 들이지 않는다(AGENTS 15·17, ADR 0042 — 예외 ledger 없음). 날짜는 처음부터 끝까지 달력일이라 시간대 변환도 없다.
 */
'use client';

import { Temporal } from '@eatbid/domain';
import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react';
import { useId, useRef, useState, type KeyboardEvent } from 'react';

import { cn } from '@/shared/lib/cn';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'] as const;

interface CalendarProps {
  readonly value: Temporal.PlainDate | null;
  readonly onValueChange: (date: Temporal.PlainDate) => void;
  /** 이 날 앞은 고를 수 없다(오늘 이후만 받는 질문 등). */
  readonly min?: Temporal.PlainDate;
  /** 처음 펼칠 달이다. 고른 날이 있으면 그 달이 먼저다. */
  readonly initialMonth: Temporal.PlainYearMonth;
  /** 오늘 표시다. 시계를 이 부품 안에서 읽지 않는다. */
  readonly today: Temporal.PlainDate;
  readonly className?: string;
}

/** 그 달의 첫 일요일부터 여섯 주를 채운다. 줄 수가 달마다 바뀌면 격자 높이가 흔들린다. */
function monthDays(month: Temporal.PlainYearMonth): readonly Temporal.PlainDate[] {
  const first = month.toPlainDate({ day: 1 });
  const start = first.subtract({ days: first.dayOfWeek % 7 });
  return Array.from({ length: 42 }, (_, index) => start.add({ days: index }));
}

function isBefore(left: Temporal.PlainDate, right: Temporal.PlainDate): boolean {
  return Temporal.PlainDate.compare(left, right) < 0;
}

const MOVES: Readonly<Record<string, Temporal.DurationLike>> = {
  ArrowLeft: { days: -1 },
  ArrowRight: { days: 1 },
  ArrowUp: { days: -7 },
  ArrowDown: { days: 7 },
  PageUp: { months: -1 },
  PageDown: { months: 1 }
};

export function Calendar({
  value,
  onValueChange,
  min,
  initialMonth,
  today,
  className
}: CalendarProps) {
  const captionId = useId();
  const gridRef = useRef<HTMLDivElement>(null);
  const [month, setMonth] = useState(() => value?.toPlainYearMonth() ?? initialMonth);
  // 키보드 초점이 머무는 날이다. 격자 안에서 Tab 자리는 이 날 하나뿐이다(roving tabindex).
  const [focused, setFocused] = useState(
    () => value ?? (min !== undefined && isBefore(today, min) ? min : today)
  );
  const days = monthDays(month);
  const focusInMonth = focused.toPlainYearMonth().equals(month)
    ? focused
    : month.toPlainDate({ day: 1 });

  function moveFocus(next: Temporal.PlainDate) {
    setFocused(next);
    setMonth(next.toPlainYearMonth());
    // 달이 바뀌면 단추가 새로 그려진 뒤에 초점을 옮긴다.
    queueMicrotask(() => {
      gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${next.toString()}"]`)?.focus();
    });
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const move = MOVES[event.key];
    if (move === undefined) return;
    event.preventDefault();
    moveFocus(focusInMonth.add(move));
  }

  return (
    <div
      data-slot='calendar'
      className={cn('w-fit rounded-control border border-line bg-card p-3', className)}
    >
      <div className='mb-2 flex items-center justify-between gap-2'>
        <button
          type='button'
          aria-label='이전 달'
          onClick={() => setMonth(month.subtract({ months: 1 }))}
          className='pressable grid size-10 place-items-center rounded-control text-ink-2 hover:bg-press focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'
        >
          <IconChevronLeft className='size-5' />
        </button>
        <div id={captionId} aria-live='polite' className='text-body font-bold tabular-nums'>
          {month.year}년 {month.month}월
        </div>
        <button
          type='button'
          aria-label='다음 달'
          onClick={() => setMonth(month.add({ months: 1 }))}
          className='pressable grid size-10 place-items-center rounded-control text-ink-2 hover:bg-press focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'
        >
          <IconChevronRight className='size-5' />
        </button>
      </div>
      <div
        ref={gridRef}
        role='grid'
        tabIndex={-1}
        aria-labelledby={captionId}
        onKeyDown={onKeyDown}
        className='grid gap-0.5'
      >
        <div role='row' className='grid grid-cols-7'>
          {WEEKDAYS.map((weekday) => (
            <div
              key={weekday}
              role='columnheader'
              className='grid h-8 place-items-center text-label text-ink-3'
            >
              {weekday}
            </div>
          ))}
        </div>
        {Array.from({ length: 6 }, (_, week) => (
          <div key={week} role='row' className='grid grid-cols-7 gap-0.5'>
            {days.slice(week * 7, week * 7 + 7).map((day) => {
              const outside = !day.toPlainYearMonth().equals(month);
              const disabled = min !== undefined && isBefore(day, min);
              const selected = value !== null && day.equals(value);
              return (
                <div key={day.toString()} role='gridcell' aria-selected={selected}>
                  <button
                    type='button'
                    data-day={day.toString()}
                    tabIndex={day.equals(focusInMonth) ? 0 : -1}
                    disabled={disabled}
                    aria-label={`${day.year}년 ${day.month}월 ${day.day}일`}
                    aria-current={day.equals(today) ? 'date' : undefined}
                    aria-pressed={selected}
                    onClick={() => {
                      setFocused(day);
                      onValueChange(day);
                    }}
                    className={cn(
                      'grid size-10 place-items-center rounded-control text-label tabular-nums text-ink-1 outline-none hover:bg-press focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:text-ink-3 disabled:opacity-50 disabled:hover:bg-transparent aria-[current=date]:font-extrabold aria-[current=date]:underline aria-[current=date]:underline-offset-4',
                      outside && 'text-ink-3',
                      selected && 'bg-brand font-bold text-on-brand hover:bg-brand-strong'
                    )}
                  >
                    {day.day}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
