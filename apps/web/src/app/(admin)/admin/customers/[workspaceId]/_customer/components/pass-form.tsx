/**
 * @module 책임: 이용권 발급과 연장이 함께 쓰는 한 폼을 그린다 — 기간(1·3·6·12달·직접 달력)·사유(기본 없음)·입금자·메모와, 기간과 새
 * 만료일을 말하는 단추(admin-area §5·§6.2). 확인 창은 없다 — 무를 수 있어서다(§7.1).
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
import { Icons } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { LoadingButton } from '@/shared/ui/loading-button';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';
import { Textarea } from '@/shared/ui/textarea';

import { earliestExpiry, previewExpiry } from '@/app/(admin)/admin/_utils/pass-dates';
import {
  GRANT_REASON_TEXT,
  rejectionText
} from '@/app/(admin)/admin/customers/_utils/present-customer';
import { dateText } from '@/app/(admin)/admin/_utils/operator-text';

type Period = '1' | '3' | '6' | '12' | 'until';
const MONTHS = ['1', '3', '6', '12'] as const;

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
  const [period, setPeriod] = useState<Period | null>(() => initialPeriod(initial.months));
  const [until, setUntil] = useState<Temporal.PlainDate | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [reason, setReason] = useState<AccountPassGrantReason | null>(initial.reason);
  const [payerName, setPayerName] = useState(initial.payerName ?? '');
  const [memo, setMemo] = useState('');
  const min = earliestExpiry(now, mode === 'extend' ? liveEndsAt : null);
  const start = mode === 'extend' ? liveEndsAt : null;

  const expiry =
    period === 'until'
      ? until
      : period === null
        ? null
        : previewExpiry({ now, liveEndsAt: start, months: Number(period) });
  const ready = expiry !== null && reason !== null && disabled !== true;
  const verb = mode === 'grant' ? '이용권 발급' : '연장';
  const label =
    expiry === null
      ? verb
      : `${period === 'until' || period === null ? '' : `${period}달 `}${verb} · 만료일 ${dateText(expiry, today)}`;
  const rejected = result?.kind === 'rejected' ? rejectionText(result.rejection, today) : null;

  const choices = [
    // 첫 칩만 `만료일`을 말하고 뒤는 날짜만 둔다 — 한 줄에 다섯 칩이 들어가야 직접 달력이 다음 줄로 밀리지 않는다(시안 ④).
    ...MONTHS.map((value, index) => {
      const date = dateText(
        previewExpiry({ now, liveEndsAt: start, months: Number(value) }),
        today
      );
      return { value, label: `${value}달`, hint: index === 0 ? `만료일 ${date}` : date };
    }),
    {
      value: 'until' as const,
      label: '직접',
      hint: until === null ? undefined : dateText(until, today)
    }
  ];

  return (
    <form
      aria-label={verb}
      className='grid gap-3.5'
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready || period === null) return;
        const trimmedPayer = payerName.trim();
        const trimmedMemo = memo.trim();
        onSubmit({
          length:
            period === 'until' && until !== null
              ? { kind: 'until', expiresOn: until.toString() }
              : { kind: 'months', months: Number(period) },
          reason,
          ...(trimmedPayer === '' ? {} : { payerName: trimmedPayer }),
          ...(trimmedMemo === '' ? {} : { memo: trimmedMemo })
        });
      }}
    >
      <div className='grid gap-1.5'>
        <span id={`${id}-period`} className='text-label text-ink-2'>
          기간
        </span>
        <div className='flex flex-wrap items-center gap-1.5'>
          <ChoiceChips
            labelledBy={`${id}-period`}
            choices={choices}
            value={period}
            disabled={disabled}
            onValueChange={(next) => {
              setPeriod(next);
              if (next === 'until') setCalendarOpen(true);
            }}
          />
          {period === 'until' ? (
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
                  value={until}
                  min={min}
                  today={today}
                  initialMonth={min.toPlainYearMonth()}
                  onValueChange={(date) => {
                    setUntil(date);
                    setCalendarOpen(false);
                  }}
                />
              </PopoverContent>
            </Popover>
          ) : null}
        </div>
      </div>
      <div className='grid gap-1.5'>
        <span id={`${id}-reason`} className='text-label text-ink-2'>
          사유
        </span>
        <ChoiceChips
          labelledBy={`${id}-reason`}
          choices={(Object.keys(GRANT_REASON_TEXT) as AccountPassGrantReason[]).map((value) => ({
            value,
            label: GRANT_REASON_TEXT[value]
          }))}
          value={reason}
          disabled={disabled}
          onValueChange={setReason}
        />
      </div>
      <div className='grid gap-1.5'>
        <Label htmlFor={`${id}-payer`} className='text-label text-ink-2'>
          입금자 <span className='text-ink-3'>(선택)</span>
        </Label>
        <Input
          id={`${id}-payer`}
          value={payerName}
          maxLength={100}
          disabled={disabled}
          onChange={(event) => setPayerName(event.target.value)}
          placeholder='통장에 찍힌 이름'
          className='h-10 text-body'
        />
      </div>
      <div className='grid gap-1.5'>
        <Label htmlFor={`${id}-memo`} className='text-label text-ink-2'>
          메모 <span className='text-ink-3'>(선택)</span>
        </Label>
        <Textarea
          id={`${id}-memo`}
          value={memo}
          maxLength={500}
          disabled={disabled}
          onChange={(event) => setMemo(event.target.value)}
          rows={2}
          placeholder='예: 12-09 입금 확인'
        />
      </div>
      <div className='flex flex-wrap items-center gap-3'>
        <LoadingButton
          type='submit'
          size='sm'
          loading={pending}
          disabled={!ready}
          aria-describedby={rejected === null ? undefined : `${id}-rejected`}
        >
          {label}
        </LoadingButton>
        {rejected === null ? null : (
          <span id={`${id}-rejected`} role='alert' className='text-label text-danger'>
            {rejected}
          </span>
        )}
      </div>
    </form>
  );
}
