/**
 * @module 책임: 한 달의 날짜 판이다. 고른 기간은 이어진 띠로, 양 끝 날은 파랑으로 보이고, 고를 수 없는 날은 눌리지 않는다. 공용 달력은 하루를 고르는 부품이라 두 달에
 * 걸친 기간을 한 판에 보이지 못해 따로 둔다.
 */
'use client';

import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';

import { firstDay, weeksOf } from '../utils/calendar';
import type { DayRange } from '../utils/condition';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'] as const;

export function DayGrid({
  month,
  today,
  range,
  onDay
}: {
  readonly month: string;
  readonly today: string;
  readonly range: DayRange;
  readonly onDay: (day: string) => void;
}) {
  const earliest = firstDay(today);
  const number = Number(month.slice(5));
  return (
    <div className='rounded-nav bg-panel px-1.5 pt-1 pb-1.5'>
      <table className='w-full table-fixed border-separate border-spacing-x-0 border-spacing-y-0.5 text-center text-table tabular-nums'>
        <caption className='sr-only'>{`${month.slice(0, 4)}년 ${number}월`}</caption>
        <thead>
          <tr>
            {WEEKDAYS.map((weekday) => (
              <th key={weekday} scope='col' className='h-7 font-medium text-ink-3'>
                {weekday}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeksOf(month).map((week, row) => (
            <tr key={week.find((day) => day !== null) ?? `${month}-${row}`}>
              {week.map((day, column) => {
                if (day === null)
                  return <td key={WEEKDAYS[column]} className='h-8 p-0' aria-hidden />;
                const start = day === range.from;
                const end = day === range.to;
                const within = day >= range.from && day <= range.to && range.from !== range.to;
                return (
                  <td
                    key={WEEKDAYS[column]}
                    className={cn(
                      'h-8 p-0',
                      within && 'bg-brand-weak',
                      within && start && 'rounded-l-row',
                      within && end && 'rounded-r-row'
                    )}
                  >
                    <Button
                      variant='ghost'
                      interaction='quiet'
                      aria-label={`${number}월 ${Number(day.slice(8))}일`}
                      aria-pressed={start || end}
                      disabled={day > today || day < earliest}
                      onClick={() => onDay(day)}
                      className='h-8 w-full rounded-row p-0 text-table font-semibold text-ink-1 disabled:text-ink-3 aria-pressed:bg-brand aria-pressed:text-on-brand'
                    >
                      {Number(day.slice(8))}
                    </Button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
