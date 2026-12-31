/** @module 책임: 접은 칸과 펼친 칸의 쌍 막대가 함께 쓰는 틀과 글 — 폭을 재는 상자, 달 이름, 견준 공고가 있는 달의 막대 한 쌍 — 을 그린다. 무엇을 보일지는 `year-pairs.css`가 폭으로 정한다. */
import type { ReactNode } from 'react';

import { PairLanes } from '@/entities/value-method/components/pair-lanes';
import type { MonthPair } from '@/entities/value-method/utils/month-pairs';
import { FlowText } from '@/shared/ui/flow-number';

import './year-pairs.css';

export function YearChart({ children }: { readonly children: ReactNode }) {
  return <div data-slot='year-chart'>{children}</div>;
}

/** @param month `2026-10` 꼴이다. */
export function MonthLabel({ month }: { readonly month: string }) {
  return (
    <span aria-hidden data-slot='pair-month'>
      {Number(month.slice(5))}
      <span data-slot='pair-month-unit'>월</span>
    </span>
  );
}

const MARKS = ['bg-tile-won', 'bg-tile-mark'] as const;

/** 내 낙찰(노랑)과 eatbid 값의 낙찰(흰색)이다. */
export function MonthBars({ counted }: { readonly counted: NonNullable<MonthPair['counted']> }) {
  return <PairLanes counted={counted} marks={MARKS} over={PairCount} />;
}

function PairCount({ count }: { readonly count: number }) {
  return (
    <span data-slot='pair-over'>
      <FlowText>{String(count)}</FlowText>
    </span>
  );
}
