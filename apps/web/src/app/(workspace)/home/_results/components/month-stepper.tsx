/** @module 책임: 달력의 달을 앞뒤로 옮긴다. 이번 달을 넣은 열두 달만 오간다 — 다른 칸들이 세는 1년과 같은 기간이다. */
'use client';

import { Button } from '@/shared/ui/button';
import { FlowText } from '@/shared/ui/flow-number';
import { Icons } from '@/shared/ui/icons';

import { monthNumber, monthTitle, shiftMonth } from '@/app/(workspace)/home/_utils/kst-text';

const MONTHS = 12;
const STEP =
  'size-11 max-lg:size-9 rounded-full bg-panel text-ink-1 hover:bg-press focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-tile-ink focus-visible:outline-solid disabled:opacity-35';

export function MonthStepper({
  month,
  thisMonth,
  onMove,
  onIntent
}: {
  readonly month: string;
  readonly thisMonth: string;
  readonly onMove: (month: string) => void;
  readonly onIntent: (month: string) => void;
}) {
  const before = shiftMonth(month, -1);
  const after = shiftMonth(month, 1);
  return (
    <div className='flex shrink-0 items-center gap-1.5'>
      <Button
        variant='ghost'
        size='icon'
        className={STEP}
        aria-label='이전 달'
        disabled={before < shiftMonth(thisMonth, 1 - MONTHS)}
        onPointerEnter={() => onIntent(before)}
        onFocus={() => onIntent(before)}
        onClick={() => onMove(before)}
      >
        <Icons.chevronLeft aria-hidden />
      </Button>
      <p
        aria-live='polite'
        className='min-w-20 text-center text-title font-extrabold tracking-tight tabular-nums'
      >
        <span aria-hidden>
          <FlowText roll='digits'>{`${monthNumber(month)}월`}</FlowText>
        </span>
        <span className='sr-only'>{monthTitle(month)}</span>
      </p>
      <Button
        variant='ghost'
        size='icon'
        className={STEP}
        aria-label='다음 달'
        disabled={after > thisMonth}
        onPointerEnter={() => onIntent(after)}
        onFocus={() => onIntent(after)}
        onClick={() => onMove(after)}
      >
        <Icons.chevronRight aria-hidden />
      </Button>
    </div>
  );
}
