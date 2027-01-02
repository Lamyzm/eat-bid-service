/** @module 책임: 통화 결과와 함께 남길 다시 연락할 날을 고르게 한다. 가까운 날은 바로 누르고 먼 날은 달력에서 고른다(#1693). */
'use client';

import { Temporal } from '@eatbid/domain';
import { useState } from 'react';

import { dateText } from '@/shared/lib/kst-text';
import { Button } from '@/shared/ui/button';
import { Calendar } from '@/shared/ui/calendar';
import { ChoiceChips } from '@/shared/ui/choice-chips';
import { Icons } from '@/shared/ui/icons';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';

import { quickDays } from '../utils/result-draft';

const NONE = 'none';

interface ContactDayFieldProps {
  readonly labelledBy: string;
  readonly on: string | null;
  readonly today: string;
  /** 전화를 거절한 업체에는 다시 연락할 날을 잡지 않는다. */
  readonly disabled: boolean;
  readonly onPick: (on: string | null) => void;
}

export function ContactDayField({ labelledBy, on, today, disabled, onPick }: ContactDayFieldProps) {
  const [open, setOpen] = useState(false);
  const { tomorrow, inThreeDays, inOneWeek } = quickDays(today);
  const choices = [
    { value: NONE, label: '정하지 않음' },
    { value: tomorrow, label: '내일' },
    { value: inThreeDays, label: dateText(inThreeDays) },
    { value: inOneWeek, label: '다음 주' }
  ];
  const quick = on === null || choices.some(({ value }) => value === on);
  const firstDay = Temporal.PlainDate.from(tomorrow);
  return (
    <div className='grid justify-items-start gap-1.5'>
      <ChoiceChips
        labelledBy={labelledBy}
        choices={choices}
        value={disabled ? NONE : quick ? (on ?? NONE) : null}
        onValueChange={(picked) => onPick(picked === NONE ? null : picked)}
        disabled={disabled}
      />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          appearance='plain'
          disabled={disabled}
          render={<Button variant='outline' className='h-10 px-3.5 text-body' />}
        >
          <Icons.calendar aria-hidden />
          {quick || disabled ? (
            '달력에서 고르기'
          ) : (
            <>
              <span className='sr-only'>다시 연락할 날</span>
              <span className='font-bold text-brand-strong'>{dateText(on)}</span>
            </>
          )}
        </PopoverTrigger>
        <PopoverContent className='w-auto p-0'>
          <Calendar
            value={on === null ? null : Temporal.PlainDate.from(on)}
            min={firstDay}
            today={Temporal.PlainDate.from(today)}
            initialMonth={firstDay.toPlainYearMonth()}
            onValueChange={(date) => {
              onPick(date.toString());
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}
