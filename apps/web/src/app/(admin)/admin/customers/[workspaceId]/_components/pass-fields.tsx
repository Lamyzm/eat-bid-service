/**
 * @module 책임: 계정 켜기와 연장 폼이 함께 쓰는 이용권 칸 셋을 그린다 — 기간과 그 만료일, 사유(기본 없음), 접어 둔 입금자·메모(admin-area §5·§7).
 * 값은 부르는 폼(`usePassForm`)이 갖는다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import { useId, useState } from 'react';

import type { AccountPassGrantReason } from '@/api/operator';
import { dateText } from '@/app/(admin)/admin/_utils/operator-text';
import { earliestExpiry } from '@/app/(admin)/admin/_utils/pass-dates';
import { GRANT_REASON_TEXT } from '@/app/(admin)/admin/customers/_utils/present-customer';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Calendar } from '@/shared/ui/calendar';
import { ChoiceChips } from '@/shared/ui/choice-chips';
import { Icons } from '@/shared/ui/icons';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';

import type { PassForm } from '../_hooks/use-pass-form';
import { PASS_MONTHS, passTermExpiry, type PassBase, type PassTerm } from '../_utils/pass-form';

const TERM_CHOICES = [
  ...PASS_MONTHS.map((value) => ({ value, label: `${value}달` })),
  { value: 'until' as const, label: '직접' }
];
const REASONS = (Object.keys(GRANT_REASON_TEXT) as AccountPassGrantReason[]).map((value) => ({
  value,
  label: GRANT_REASON_TEXT[value]
}));

interface PassTermFieldProps {
  readonly form: PassForm;
  readonly base: PassBase;
  readonly today: Temporal.PlainDate;
  readonly expiryLabel: '만료일' | '새 만료일';
  /** 계정 켜기 폼에서는 만료일이 이 폼의 답이라 크게 쓴다. */
  readonly large?: boolean;
}

export function PassTermField({
  form,
  base,
  today,
  expiryLabel,
  large = false
}: PassTermFieldProps) {
  const labelId = useId();
  return (
    <form.AppField name='term'>
      {(field) => {
        const term = field.state.value;
        const expiry = passTermExpiry(term, base);
        return (
          <div className='grid gap-1'>
            <span
              id={labelId}
              className={large ? 'mb-1 text-label font-semibold text-ink-2' : 'sr-only'}
            >
              이용 기간
            </span>
            <ChoiceChips
              className={large ? 'grid grid-cols-5 *:justify-center' : undefined}
              labelledBy={labelId}
              choices={TERM_CHOICES}
              value={term.period}
              onValueChange={(period) => field.handleChange({ ...term, period })}
            />
            <div className='flex h-11 items-center justify-between gap-3 text-label text-ink-2'>
              <span>{expiryLabel}</span>
              {term.period === 'until' ? (
                <ExpiryPicker term={term} base={base} today={today} onChange={field.handleChange} />
              ) : (
                <b
                  aria-live='polite'
                  className={cn(
                    'font-extrabold text-ink-1 tabular-nums',
                    large ? 'text-section' : 'text-body'
                  )}
                >
                  {expiry === null ? null : dateText(expiry, today)}
                </b>
              )}
            </div>
          </div>
        );
      }}
    </form.AppField>
  );
}

function ExpiryPicker({
  term,
  base,
  today,
  onChange
}: {
  readonly term: PassTerm;
  readonly base: PassBase;
  readonly today: Temporal.PlainDate;
  readonly onChange: (term: PassTerm) => void;
}) {
  const [open, setOpen] = useState(false);
  const min = earliestExpiry(base.now, base.liveEndsAt);
  const shown = term.until === null ? '날짜 고르기' : dateText(term.until, today);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        appearance='plain'
        render={<Button variant='outline' size='sm' className='tabular-nums' />}
      >
        <Icons.calendar aria-hidden />
        {shown}
      </PopoverTrigger>
      <PopoverContent align='end' className='w-auto p-0'>
        <Calendar
          value={term.until}
          min={min}
          today={today}
          initialMonth={min.toPlainYearMonth()}
          onValueChange={(until) => {
            onChange({ ...term, until });
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

export function PassReasonField({
  form,
  large = false
}: {
  readonly form: PassForm;
  readonly large?: boolean;
}) {
  const labelId = useId();
  return (
    <form.AppField name='reason'>
      {(field) => (
        <div className='grid gap-1'>
          <span
            id={labelId}
            className={large ? 'mb-1 text-label font-semibold text-ink-2' : 'sr-only'}
          >
            사유
          </span>
          <ChoiceChips
            className={large ? 'grid grid-cols-4 *:justify-center' : undefined}
            labelledBy={labelId}
            choices={REASONS}
            value={field.state.value}
            onValueChange={field.handleChange}
          />
        </div>
      )}
    </form.AppField>
  );
}

/** 대부분은 기간과 사유만 고르므로 입금자와 메모는 접어 둔다. */
export function PassNoteFields({ form }: { readonly form: PassForm }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <Button
        variant='link'
        size='sm'
        className='justify-self-start px-0 text-label'
        aria-expanded={false}
        onClick={() => setOpen(true)}
      >
        입금자, 메모 쓰기
      </Button>
    );
  }
  return (
    // 한 줄에 놓는다. 위아래로 쌓으면 낮은 창에서 펼침이 길어져 단추 옆으로 자리를 옮긴다.
    <div className='grid grid-cols-2 gap-2'>
      <form.AppField name='payerName'>
        {(field) => (
          <field.TextField
            label='입금자'
            // 펼친 단추가 사라지므로 초점을 첫 칸으로 옮긴다.
            autoFocus
            fieldClassName='gap-1.5'
            labelClassName='text-label text-ink-2'
            maxLength={100}
            placeholder='통장에 찍힌 이름'
            className='h-10 text-body'
          />
        )}
      </form.AppField>
      <form.AppField name='memo'>
        {(field) => (
          <field.TextField
            label='메모'
            fieldClassName='gap-1.5'
            labelClassName='text-label text-ink-2'
            maxLength={500}
            className='h-10 text-body'
          />
        )}
      </form.AppField>
    </div>
  );
}
