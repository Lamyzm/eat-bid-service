/** @module 책임: 한 달의 평일을 다섯 열로 놓고 날마다 개찰 건수와 결과 비율 막대를 그린다. 고른 날은 부르는 쪽이 갖는다. */
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';

import { DAY_RESULTS, openedCount, WEEKDAYS, type DayResult } from '../utils/results-sample';

const HEADS = ['월', '화', '수', '목', '금'] as const;

export function ResultCalendar({
  day,
  onPick
}: {
  readonly day: number;
  readonly onPick: (day: number) => void;
}) {
  return (
    <div className='grid min-h-0 flex-1 auto-rows-fr grid-cols-5 grid-rows-[1.25rem] gap-1.5 text-center text-table'>
      {HEADS.map((head) => (
        <span key={head} className='text-tile-sub'>
          {head}
        </span>
      ))}
      {WEEKDAYS.map((weekday) => (
        <CalendarDay
          key={weekday}
          day={weekday}
          result={DAY_RESULTS.find((entry) => entry.day === weekday)}
          picked={weekday === day}
          onPick={onPick}
        />
      ))}
    </div>
  );
}

function CalendarDay({
  day,
  result,
  picked,
  onPick
}: {
  readonly day: number;
  readonly result: DayResult | undefined;
  readonly picked: boolean;
  readonly onPick: (day: number) => void;
}) {
  if (result === undefined)
    return (
      <span className='rounded-control border border-tile-line px-2 py-1 text-left text-tile-sub tabular-nums'>
        {day}
      </span>
    );
  return (
    <Button
      variant='ghost'
      aria-pressed={picked}
      aria-label={`11월 ${day}일 개찰 ${openedCount(result)}건`}
      onClick={() => onPick(day)}
      className={cn(
        'flex h-full min-h-0 w-full flex-col items-stretch justify-between gap-0 overflow-hidden rounded-control bg-panel px-2 py-1.5 text-left text-ink-1 tabular-nums max-lg:items-center max-lg:justify-center max-lg:p-0',
        picked && 'outline-2 -outline-offset-2 outline-ink-1 outline-solid'
      )}
    >
      <span className='flex justify-between gap-1 text-table leading-tight max-lg:hidden'>
        <span>{day}</span>
        {result.won > 0 ? <span className='text-caution'>낙찰 {result.won}</span> : null}
      </span>
      <span className='text-subhead leading-tight font-bold'>{openedCount(result)}건</span>
      <span aria-hidden className='flex h-1.5 gap-0.5 max-lg:hidden'>
        <Share count={result.won} className='bg-tile-won' />
        <Share count={result.above} className='bg-tile-mark' />
        <Share count={result.below} className='bg-tile-track' />
      </span>
    </Button>
  );
}

function Share({ count, className }: { readonly count: number; readonly className: string }) {
  return count === 0 ? null : (
    <span className={cn('rounded-full', className)} style={{ flexGrow: count }} />
  );
}
