/**
 * @module 책임: 결과 `내 공고` 판 맨 위 — 개찰 달 칩(최근 달 몇 개)과 주인공(`11월 낙찰` 이름표 → 32 답 숫자 → 한 줄), 오른쪽 결과 칩 —
 * 을 그린다(시안 R3 `.mchips`·`.l-head`). 달은 이 판만 거르는 조건이라 판 안 맨 위에 둔다.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';

import { monthHref } from '@/app/(workspace)/results/_utils/results-search';

import type { MineHeadView } from '../utils/present-mine-head';

export function MonthChips({
  head,
  businessIds
}: {
  readonly head: MineHeadView;
  readonly businessIds: readonly string[];
}) {
  const latest = head.months.at(-1)?.month ?? '';
  return (
    <nav
      aria-label='개찰 달'
      className='flex gap-1 overflow-x-auto px-2 pt-5 [scrollbar-width:none] max-sm:pt-4'
    >
      {head.months.map((month) => (
        <Link
          key={month.month}
          href={monthHref(month.month, latest, businessIds)}
          aria-current={month.current ? 'page' : undefined}
          className='inline-flex h-8 shrink-0 items-center rounded-row px-3 text-label font-medium whitespace-nowrap text-ink-2 outline-none hover:bg-press hover:text-ink-1 focus-visible:outline-2 focus-visible:outline-brand aria-[current=page]:bg-press aria-[current=page]:text-ink-1'
        >
          {month.label}
        </Link>
      ))}
    </nav>
  );
}

export function MineHero({
  label,
  value,
  line,
  chips
}: {
  /** `11월 낙찰` 또는 `양산축산 · 11월 낙찰`. */
  readonly label: string;
  readonly value: string;
  readonly line: readonly string[];
  /** 오른쪽 결과 칩. 빈 달에는 없다. */
  readonly chips?: ReactNode;
}) {
  return (
    <div
      data-slot='mine-hero'
      className='flex flex-wrap items-end justify-between gap-x-8 gap-y-4 px-5 pt-3 pb-1 max-sm:items-start max-sm:gap-3 max-sm:px-4'
    >
      <div className='min-w-0'>
        <h2 id='mine-hero' className='text-label font-normal text-ink-3'>
          {label}
        </h2>
        <p className='mt-0.5 text-value leading-tight font-bold tracking-tight tabular-nums'>
          {value}
        </p>
        <p className='mt-1 text-label text-ink-2 [text-wrap:pretty]'>
          {line.map((part, index) => (
            <span key={part}>
              {index === 0 ? null : <span aria-hidden='true'> · </span>}
              <span className='whitespace-nowrap'>{part}</span>
            </span>
          ))}
        </p>
      </div>
      {chips}
    </div>
  );
}
