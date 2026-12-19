/**
 * @module 책임: 성적 화면 사업장 판 아래쪽의 달별 낙찰 그림(달마다 내 값·eatbid 값 막대 둘, 넣은 공고 수)과 기간 고르개(3·6·12달)를
 * 그린다. 넣은 공고가 없거나 값이 없는 달은 막대 없이 끊고 그 까닭을 말한다 — 0으로 채우면 진 달처럼 읽힌다. 이용권 밖 달도
 * 미리 계산해 둔 값을 eatbid 값으로 센 막대다(#1150 — 로더가 옮긴다). 인쇄에는 기간 고르개를
 * 뺀다 — 종이에서는 누를 수 없다(#444).
 *
 * 막대 높이는 건수에 비례하되 가장 높은 막대가 그림 칸을 넘지 않게 한 건의 높이를 줄인다. 축 눈금 대신 막대 위에 건수를 적는다.
 */
import Link from 'next/link';

import { formatCount } from '@/shared/lib/number-format';
import { cn } from '@/shared/lib/cn';

import type { TrendOption } from '@/app/(workspace)/review/_utils/review-search';
import { gapText, type TrendMonth, type TrendView } from '../utils/present-trend';

/** 그림 칸 높이(px)와 한 건의 가장 큰 높이(px)다. */
const PLOT_HEIGHT = 96;
const UNIT_HEIGHT = 24;

const SEGMENT =
  'inline-flex h-9 min-w-14 items-center justify-center rounded-chip px-3 text-label font-semibold text-ink-2 hover:text-ink-1 aria-[current=true]:bg-panel aria-[current=true]:font-bold aria-[current=true]:text-ink-1';

const BAR_TONE = {
  mine: 'bg-ink-3',
  ours: 'bg-brand'
} as const;

function Bar({
  count,
  unit,
  tone
}: {
  readonly count: number;
  readonly unit: number;
  readonly tone: keyof typeof BAR_TONE;
}) {
  return (
    <span className='grid w-5 justify-items-center gap-1'>
      <span
        className={cn(
          'text-label font-bold tabular-nums',
          count === 0 ? 'text-ink-2' : tone === 'ours' ? 'text-brand-strong' : 'text-ink-1'
        )}
      >
        {count}
      </span>
      <span
        className={cn('block w-4 rounded-t-sm', BAR_TONE[tone])}
        style={{ height: `${Math.max(count * unit, 2)}px` }}
      />
    </span>
  );
}

function spokenOf(cell: TrendMonth): string {
  if (cell.gap === null)
    return `${cell.monthText} 공고 ${formatCount(cell.placed)}, 내 값 낙찰 ${formatCount(cell.mine.count)}, eatbid 값 낙찰 ${formatCount(cell.ours.count)}`;
  return `${cell.monthText} ${gapText(cell.gap)}`;
}

function MonthColumn({ cell, unit }: { readonly cell: TrendMonth; readonly unit: number }) {
  const spoken = spokenOf(cell);
  return (
    <li className='grid min-w-0 content-end justify-items-center'>
      <span className='sr-only'>{spoken}</span>
      <span
        aria-hidden
        className={cn(
          'flex w-full items-end justify-center gap-1.5 border-b',
          cell.gap === null ? 'border-ink-3' : 'border-dashed border-line'
        )}
        style={{ height: `${PLOT_HEIGHT + 24}px` }}
      >
        {cell.gap === null ? (
          <>
            <Bar count={cell.mine.count} unit={unit} tone='mine' />
            <Bar count={cell.ours.count} unit={unit} tone='ours' />
          </>
        ) : null}
      </span>
      <span aria-hidden className='mt-2 grid justify-items-center'>
        <span className='text-label font-bold text-ink-1'>
          {cell.yearText === null ? null : (
            <span className='mr-1 font-medium text-ink-2'>{cell.yearText}</span>
          )}
          {cell.monthText}
        </span>
        <span className='text-label text-ink-2 tabular-nums'>
          {cell.gap === null ? `공고 ${formatCount(cell.placed)}` : gapText(cell.gap)}
        </span>
      </span>
    </li>
  );
}

export function MonthTrend({
  trend,
  options,
  titleId
}: {
  readonly trend: TrendView;
  readonly options: readonly TrendOption[];
  readonly titleId: string;
}) {
  const highest = Math.max(
    1,
    ...trend.cells.map((cell) =>
      cell.gap === null ? Math.max(cell.mine.count, cell.ours.count) : 0
    )
  );
  const unit = Math.min(UNIT_HEIGHT, PLOT_HEIGHT / highest);
  return (
    <section aria-labelledby={titleId} data-slot='month-trend' className='grid gap-4'>
      <div className='flex flex-wrap items-center justify-between gap-x-6 gap-y-3'>
        <div className='flex flex-wrap items-baseline gap-x-4 gap-y-1'>
          <h3 id={titleId} className='text-body font-bold'>
            달별 낙찰
          </h3>
          <p className='flex gap-x-2.5 text-label text-ink-2 tabular-nums'>
            <span>{trend.rangeText}</span>
            <span>넣은 공고 {formatCount(trend.placed)}</span>
          </p>
          <p className='flex items-center gap-x-4 text-label text-ink-2 tabular-nums'>
            {/* 두 수는 위 묶음 머리와 같은 바탕(eatbid 값이 있던 공고)에서 센 낙찰이다. 바로 앞 `넣은 공고 N건`의 일부로 읽히지 않게 적는다(#1150). */}
            <span>eatbid 값이 있던 공고 중 낙찰</span>
            <span className='inline-flex items-center gap-1.5'>
              <span aria-hidden className='size-2.5 rounded-sm bg-ink-3' />내 값{' '}
              <b className='text-ink-1'>{formatCount(trend.mine)}</b>
            </span>
            <span className='inline-flex items-center gap-1.5'>
              <span aria-hidden className='size-2.5 rounded-sm bg-brand' />
              eatbid 값 <b className='text-brand-strong'>{formatCount(trend.ours)}</b>
            </span>
          </p>
        </div>
        <nav aria-label='달별 낙찰 기간' className='flex rounded-control bg-line p-1 print:hidden'>
          {options.map((option) => (
            <Link
              key={option.months}
              href={option.href}
              scroll={false}
              aria-current={option.selected ? 'true' : undefined}
              className={SEGMENT}
            >
              {option.months}달
            </Link>
          ))}
        </nav>
      </div>
      <ol
        className='grid gap-x-2'
        style={{ gridTemplateColumns: `repeat(${trend.cells.length}, minmax(0, 1fr))` }}
      >
        {trend.cells.map((cell) => (
          <MonthColumn key={cell.month} cell={cell} unit={unit} />
        ))}
      </ol>
    </section>
  );
}
