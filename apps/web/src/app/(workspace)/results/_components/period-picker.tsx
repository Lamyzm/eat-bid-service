/** @module 책임: 여섯 칸이 함께 세는 기간을 고른다 — 앞뒤 달(해)로 옮기는 화살표와 월·연·전체 단추. 기간 글의 폭이 고정이라 달을 넘겨도 단추가 움직이지 않는다. */
'use client';

import { useState } from 'react';

import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { Segments } from '@/shared/ui/segments';

import { useBoardScope } from '../_hooks/use-board-scope';
import { usePeriod } from '../_hooks/use-period';
import { periodOfKind, periodTitle, stepped, type Period, type PeriodKind } from '../_utils/period';

const KINDS = [
  { value: 'month', label: '월' },
  { value: 'year', label: '연' },
  { value: 'all', label: '전체' }
] as const satisfies readonly { readonly value: PeriodKind; readonly label: string }[];

export function PeriodPicker() {
  const { thisMonth, landingMonth } = useBoardScope();
  const { period, pickPeriod } = usePeriod();
  const [lastMonth, setLastMonth] = useState(landingMonth);
  const month = period.kind === 'month' ? period.month : lastMonth;

  function pick(next: Period) {
    if (period.kind === 'month') setLastMonth(period.month);
    pickPeriod(next);
  }

  return (
    <div className='flex min-w-0 items-center gap-3 max-sm:w-full max-sm:justify-between'>
      <div className='flex items-center gap-0.5'>
        <StepButton
          label={period.kind === 'year' ? '이전 해' : '이전 달'}
          target={stepped(period, -1, thisMonth)}
          onStep={pick}
        >
          <Icons.chevronLeft aria-hidden />
        </StepButton>
        <p
          aria-live='polite'
          className='w-31 text-center text-control font-bold whitespace-nowrap text-ink-1 tabular-nums'
        >
          {periodTitle(period)}
        </p>
        <StepButton
          label={period.kind === 'year' ? '다음 해' : '다음 달'}
          target={stepped(period, 1, thisMonth)}
          onStep={pick}
        >
          <Icons.chevronRight aria-hidden />
        </StepButton>
      </div>
      <Segments
        label='기간'
        options={KINDS}
        value={period.kind}
        onPick={(kind) => pick(periodOfKind(kind, period, month))}
      />
    </div>
  );
}

function StepButton({
  label,
  target,
  onStep,
  children
}: {
  readonly label: string;
  /** 더 갈 곳이 없으면 null이고 단추가 꺼진다. */
  readonly target: Period | null;
  readonly onStep: (period: Period) => void;
  readonly children: React.ReactNode;
}) {
  return (
    <Button
      variant='ghost'
      size='icon'
      className='size-9 rounded-full text-ink-1 disabled:opacity-35'
      aria-label={label}
      disabled={target === null}
      onClick={() => {
        if (target !== null) onStep(target);
      }}
    >
      {children}
    </Button>
  );
}
