/**
 * @module 책임: 이용권 발급과 연장이 함께 쓰는 한 폼을 그린다 — 기간(1·3·6·12달·직접 달력)·사유(기본 없음)·입금자·메모와, 기간과 새
 * 만료일을 말하는 단추(admin-area §5·§6.2). 값은 TanStack Form 하나가 소유한다(ADR 0023, #868). 확인 창은 없다 — 무를 수 있어서다(§7.1).
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import { useId, useState } from 'react';

import type {
  AccountPassCommandResult,
  AccountPassGrantReason,
  AccountPassLength
} from '@/api/operator';
import { Calendar } from '@/shared/ui/calendar';
import { ChoiceChips } from '@/shared/ui/choice-chips';
import { useAppForm } from '@/shared/ui/form';
import { Icons } from '@/shared/ui/icons';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';

import { earliestExpiry, previewExpiry } from '@/app/(admin)/admin/_utils/pass-dates';
import {
  GRANT_REASON_TEXT,
  rejectionText
} from '@/app/(admin)/admin/customers/_utils/present-customer';
import { dateText } from '@/app/(admin)/admin/_utils/operator-text';

type Period = '1' | '3' | '6' | '12' | 'until';
const MONTHS = ['1', '3', '6', '12'] as const;

/** 기간 칩과 `직접` 달력은 한 질문(얼마나)의 두 손잡이라 한 칸으로 둔다. 달력 날은 `직접`을 골랐을 때만 쓴다. */
interface Term {
  readonly period: Period | null;
  readonly until: Temporal.PlainDate | null;
}

export interface PassFormCommand {
  readonly length: AccountPassLength;
  readonly reason: AccountPassGrantReason;
  readonly payerName?: string;
  readonly memo?: string;
}

interface PassFormProps {
  /** `grant`는 오늘부터, `extend`는 살아 있는 끝부터 잇는다. */
  readonly mode: 'grant' | 'extend';
  readonly now: Temporal.Instant;
  readonly today: Temporal.PlainDate;
  readonly liveEndsAt: string | null;
  /** 연장은 지난번 기간·사유·입금자가 골라진 채 펼친다. 발급은 아무것도 고르지 않는다. */
  readonly initial: {
    readonly months: number | null;
    readonly reason: AccountPassGrantReason | null;
    readonly payerName: string | null;
  };
  readonly disabled?: boolean;
  readonly pending: boolean;
  readonly result: AccountPassCommandResult | undefined;
  readonly onSubmit: (command: PassFormCommand) => void;
}

function initialPeriod(months: number | null): Period | null {
  const text = months === null ? null : String(months);
  return MONTHS.find((value) => value === text) ?? null;
}

export function PassForm({
  mode,
  now,
  today,
  liveEndsAt,
  initial,
  disabled,
  pending,
  result,
  onSubmit
}: PassFormProps) {
  const id = useId();
  const [calendarOpen, setCalendarOpen] = useState(false);
  const min = earliestExpiry(now, mode === 'extend' ? liveEndsAt : null);
  const start = mode === 'extend' ? liveEndsAt : null;
  const verb = mode === 'grant' ? '이용권 발급' : '연장';
  const rejected = result?.kind === 'rejected' ? rejectionText(result.rejection, today) : null;

  const expiryOf = (term: Term) =>
    term.period === 'until'
      ? term.until
      : term.period === null
        ? null
        : previewExpiry({ now, liveEndsAt: start, months: Number(term.period) });

  const form = useAppForm({
    defaultValues: {
      term: { period: initialPeriod(initial.months), until: null } as Term,
      reason: initial.reason as AccountPassGrantReason | null,
      payerName: initial.payerName ?? '',
      memo: ''
    },
    onSubmit: ({ value }) => {
      // 기간·사유를 고르기 전엔 단추가 꺼져 있다. Enter 제출도 같은 판정으로 막는다.
      const { period, until } = value.term;
      if (disabled === true || period === null || value.reason === null) return;
      if (expiryOf(value.term) === null) return;
      const trimmedPayer = value.payerName.trim();
      const trimmedMemo = value.memo.trim();
      onSubmit({
        length:
          period === 'until' && until !== null
            ? { kind: 'until', expiresOn: until.toString() }
            : { kind: 'months', months: Number(period) },
        reason: value.reason,
        ...(trimmedPayer === '' ? {} : { payerName: trimmedPayer }),
        ...(trimmedMemo === '' ? {} : { memo: trimmedMemo })
      });
    }
  });

  // 첫 칩만 `만료일`을 말하고 뒤는 날짜만 둔다 — 한 줄에 다섯 칩이 들어가야 직접 달력이 다음 줄로 밀리지 않는다(시안 ④).
  const monthChoices = MONTHS.map((value, index) => {
    const date = dateText(previewExpiry({ now, liveEndsAt: start, months: Number(value) }), today);
    return { value, label: `${value}달`, hint: index === 0 ? `만료일 ${date}` : date };
  });

  return (
    <form.AppForm>
      <form.FormFrame aria-label={verb} className='grid gap-3.5'>
        <form.AppField name='term'>
          {(field) => {
            const term = field.state.value;
            return (
              <div className='grid gap-1.5'>
                <span id={`${id}-period`} className='text-label text-ink-2'>
                  기간
                </span>
                <div className='flex flex-wrap items-center gap-1.5'>
                  <ChoiceChips
                    labelledBy={`${id}-period`}
                    choices={[
                      ...monthChoices,
                      {
                        value: 'until' as const,
                        label: '직접',
                        hint: term.until === null ? undefined : dateText(term.until, today)
                      }
                    ]}
                    value={term.period}
                    disabled={disabled}
                    onValueChange={(next) => {
                      field.handleChange({ ...term, period: next });
                      if (next === 'until') setCalendarOpen(true);
                    }}
                  />
                  {term.period === 'until' ? (
                    <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
                      <PopoverTrigger
                        render={
                          <button
                            type='button'
                            aria-label='만료일 고르기'
                            className='pressable grid size-10 place-items-center rounded-control bg-press text-ink-2 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'
                          />
                        }
                      >
                        <Icons.calendar aria-hidden className='size-5' />
                      </PopoverTrigger>
                      <PopoverContent className='w-auto p-0'>
                        <Calendar
                          value={term.until}
                          min={min}
                          today={today}
                          initialMonth={min.toPlainYearMonth()}
                          onValueChange={(date) => {
                            field.handleChange({ ...term, until: date });
                            setCalendarOpen(false);
                          }}
                        />
                      </PopoverContent>
                    </Popover>
                  ) : null}
                </div>
              </div>
            );
          }}
        </form.AppField>
        <form.AppField name='reason'>
          {(field) => (
            <div className='grid gap-1.5'>
              <span id={`${id}-reason`} className='text-label text-ink-2'>
                사유
              </span>
              <ChoiceChips
                labelledBy={`${id}-reason`}
                choices={(Object.keys(GRANT_REASON_TEXT) as AccountPassGrantReason[]).map(
                  (value) => ({ value, label: GRANT_REASON_TEXT[value] })
                )}
                value={field.state.value}
                disabled={disabled}
                onValueChange={field.handleChange}
              />
            </div>
          )}
        </form.AppField>
        <form.AppField name='payerName'>
          {(field) => (
            <field.TextField
              label={
                <>
                  입금자 <span className='text-ink-3'>(선택)</span>
                </>
              }
              fieldClassName='gap-1.5'
              labelClassName='text-label text-ink-2'
              maxLength={100}
              disabled={disabled}
              placeholder='통장에 찍힌 이름'
              className='h-10 text-body'
            />
          )}
        </form.AppField>
        <form.AppField name='memo'>
          {(field) => (
            <field.TextareaField
              label={
                <>
                  메모 <span className='text-ink-3'>(선택)</span>
                </>
              }
              fieldClassName='gap-1.5'
              labelClassName='text-label text-ink-2'
              maxLength={500}
              disabled={disabled}
              rows={2}
              placeholder='예: 12-09 입금 확인'
            />
          )}
        </form.AppField>
        <div className='flex flex-wrap items-center gap-3'>
          <form.Subscribe selector={(state) => state.values}>
            {(values) => {
              const expiry = expiryOf(values.term);
              const ready = expiry !== null && values.reason !== null && disabled !== true;
              const period = values.term.period;
              return (
                <form.SubmitButton
                  size='sm'
                  loading={pending}
                  disabled={!ready}
                  aria-describedby={rejected === null ? undefined : `${id}-rejected`}
                >
                  {expiry === null
                    ? verb
                    : `${period === 'until' || period === null ? '' : `${period}달 `}${verb} · 만료일 ${dateText(expiry, today)}`}
                </form.SubmitButton>
              );
            }}
          </form.Subscribe>
          {rejected === null ? null : (
            <span id={`${id}-rejected`} role='alert' className='text-label text-danger'>
              {rejected}
            </span>
          )}
        </div>
      </form.FormFrame>
    </form.AppForm>
  );
}
