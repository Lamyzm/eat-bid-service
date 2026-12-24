/** @module 책임: 기간을 달력에서 직접 고르는 판이다. 첫 번째 누름이 시작, 두 번째 누름이 끝이고 앞뒤를 바꿔 눌러도 된다. */
'use client';

import { useState } from 'react';

import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { NativeSelect, NativeSelectOption } from '@/shared/ui/native-select';

import { BoardSegments } from '@/app/(workspace)/auctions/[auctionId]/_components/board-segments';
import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { dotDate } from '@/app/(workspace)/auctions/[auctionId]/_utils/clock-text';
import { calendarMonths, spanOf } from '../utils/calendar';
import { rangeOf, RECENTS, type RegionCondition } from '../utils/condition';
import { DayGrid } from './day-grid';

type Period = RegionCondition['period'];

export function PeriodPanel({
  period,
  onPick
}: {
  readonly period: Period;
  readonly onPick: (period: Period) => void;
}) {
  const today = useAuctionScope().reads.market?.to;
  return today === undefined ? null : <Calendar period={period} today={today} onPick={onPick} />;
}

function Calendar({
  period,
  today,
  onPick
}: {
  readonly period: Period;
  readonly today: string;
  readonly onPick: (period: Period) => void;
}) {
  const range = rangeOf(period, today);
  const months = calendarMonths(today);
  const [month, setMonth] = useState(range.to.slice(0, 7));
  const [start, setStart] = useState<string | null>(null);
  const at = months.indexOf(month);
  const go = (index: number) => setMonth(months[index] ?? month);
  return (
    <div className='min-h-0 overflow-y-auto [scrollbar-width:none]'>
      <BoardSegments
        tone='brand'
        label='기간'
        value={typeof period === 'string' ? period : null}
        options={RECENTS}
        onPick={(next) => {
          setStart(null);
          onPick(next);
        }}
        className='mb-1 lg:hidden'
      />
      <div className='flex items-center justify-between'>
        <TurnButton name='앞 달' disabled={at <= 0} onClick={() => go(at - 1)}>
          <Icons.chevronLeft aria-hidden className='size-4.5' />
        </TurnButton>
        <NativeSelect
          aria-label='달'
          value={month}
          onChange={(event) => setMonth(event.target.value)}
          className='[&>select]:h-9 [&>select]:border-0 [&>select]:text-label [&>select]:font-bold'
        >
          {months.map((each) => (
            <NativeSelectOption key={each} value={each}>
              {`${each.slice(0, 4)}년 ${Number(each.slice(5))}월`}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <TurnButton name='다음 달' disabled={at >= months.length - 1} onClick={() => go(at + 1)}>
          <Icons.chevronRight aria-hidden className='size-4.5' />
        </TurnButton>
      </div>
      <DayGrid
        month={month}
        today={today}
        range={start === null ? range : { from: start, to: start }}
        onDay={(day) => {
          if (start === null) return setStart(day);
          setStart(null);
          onPick(spanOf(start, day));
        }}
      />
      <p role='status' className='pt-2.5 text-center text-label tabular-nums'>
        {start === null ? (
          <>
            <b>{dotDate(range.from)}</b>부터 <b>{dotDate(range.to)}</b>까지
          </>
        ) : (
          <>
            <b>{dotDate(start)}</b>부터, 끝 날짜를 눌러 주세요
          </>
        )}
      </p>
    </div>
  );
}

function TurnButton({
  name,
  disabled,
  onClick,
  children
}: {
  readonly name: string;
  readonly disabled: boolean;
  readonly onClick: () => void;
  readonly children: React.ReactNode;
}) {
  return (
    <Button
      variant='ghost'
      interaction='quiet'
      aria-label={name}
      disabled={disabled}
      onClick={onClick}
      className={cn('size-10 rounded-control p-0 text-tile-ink hover:bg-tile-line')}
    >
      {children}
    </Button>
  );
}
