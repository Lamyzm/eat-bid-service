/** @module 책임: 보는 날의 제목과 앞뒤 개찰일 화살표, 달력 단추를 한 줄에 놓는다. 제목의 너비가 고정이라 날을 넘겨도 화살표가 손 밑에서 움직이지 않는다. */
'use client';

import type { ReactNode } from 'react';

import { dateText } from '@/shared/lib/kst-text';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import type { ChosenDay } from '@/app/(workspace)/openings/_hooks/use-day-choice';

export function DayHeading({
  choice: { day, previousDay, nextDay },
  onDay,
  calendar
}: {
  readonly choice: ChosenDay;
  readonly onDay: (day: string) => void;
  readonly calendar: ReactNode;
}) {
  return (
    <>
      <StepButton label='이전 개찰일' target={previousDay} onDay={onDay}>
        <Icons.chevronLeft aria-hidden />
      </StepButton>
      <h1
        aria-live='polite'
        className='w-46 text-center text-title font-extrabold tracking-tight whitespace-nowrap text-ink-1 tabular-nums'
      >
        {dateText(day)} 개찰
      </h1>
      <StepButton label='다음 개찰일' target={nextDay} onDay={onDay}>
        <Icons.chevronRight aria-hidden />
      </StepButton>
      {calendar}
    </>
  );
}

function StepButton({
  label,
  target,
  onDay,
  children
}: {
  readonly label: string;
  /** 갈 날이 없으면 null이고 단추가 꺼진다. */
  readonly target: string | null;
  readonly onDay: (day: string) => void;
  readonly children: ReactNode;
}) {
  return (
    <Button
      variant='ghost'
      size='icon'
      className='rounded-full text-ink-2 disabled:opacity-35'
      aria-label={label}
      disabled={target === null}
      onClick={() => {
        if (target !== null) onDay(target);
      }}
    >
      {children}
    </Button>
  );
}
