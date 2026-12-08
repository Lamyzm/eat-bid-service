/**
 * @module 책임: 심화 분석 첫 판 — 머리(제목·기간·사업장 고르개), 머리 숫자 넷과 달별 투찰률 그래프(하한선 범위 띠·평균 선·넣은 공고
 * 점·달 칸) — 을 그린다. 머리 칸의 표식은 그래프의 선·띠·점과 같은 모양이라 칸과 그림을 짝지어 읽는다.
 */
import type { ReactNode } from 'react';

import { RateChart } from '@/entities/rate-chart/components/rate-chart';
import type { RateChartInput } from '@/entities/rate-chart/utils/present-rate-chart';
import { cn } from '@/shared/lib/cn';

import type { BoardHead, HeadCell } from '../utils/present-board';

const MARKS: Record<HeadCell['mark'], string> = {
  winning: 'h-0.5 w-4 bg-brand',
  mine: 'h-0.5 w-4 bg-ink-1',
  floor: 'h-3 w-4 rounded-sm bg-line',
  below: 'size-2 rounded-full bg-danger'
};

export function BoardPanel({
  title,
  rangeText,
  head,
  chart,
  tools
}: {
  readonly title: string;
  readonly rangeText: string;
  readonly head: BoardHead;
  readonly chart: RateChartInput;
  readonly tools: ReactNode;
}) {
  return (
    <section
      aria-labelledby='analysis-board-title'
      data-slot='analysis-board'
      className='grid gap-4 rounded-panel bg-card px-7 py-6'
    >
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div className='flex flex-wrap items-baseline gap-3'>
          <h2 id='analysis-board-title' className='text-title font-bold'>
            {title} 달별 투찰률
          </h2>
          <span className='text-body text-ink-2'>{rangeText}</span>
        </div>
        {tools}
      </div>
      <dl className='grid grid-cols-2 border-y border-line lg:grid-cols-4 lg:divide-x lg:divide-line'>
        {head.cells.map((cell) => (
          <div
            key={cell.label}
            data-slot='analysis-head-cell'
            className='grid content-start gap-0.5 px-4 py-3 first:pl-0'
          >
            <dt className='flex items-center gap-2 text-body font-semibold text-ink-1'>
              <span aria-hidden className={cn('inline-block shrink-0', MARKS[cell.mark])} />
              {cell.label}
            </dt>
            <dd
              className={cn(
                'text-title font-bold tabular-nums',
                cell.mark === 'below' && cell.value !== '0건' ? 'text-danger' : 'text-ink-1'
              )}
            >
              {cell.value}
            </dd>
            {cell.details.map((line) => (
              <dd key={line} className='text-label text-ink-2 tabular-nums'>
                {line}
              </dd>
            ))}
          </div>
        ))}
      </dl>
      <RateChart input={chart} />
    </section>
  );
}
