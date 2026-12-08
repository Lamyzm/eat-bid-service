/**
 * @module 책임: 공고 사실 판을 그린다 — 맨 위 결과 칸(낙찰 업체·낙찰 값·하한선·하한미달, 개찰 전·명단 대기면 한 칸)과 그 아래 eaT 공고
 * 사실 이름·값 줄, 낙찰 조건 한 줄.
 */
import { cn } from '@/shared/lib/cn';

import type { FactsView, ResultCell } from '../utils/present-facts';

const TONE: Readonly<Record<ResultCell['tone'], string>> = {
  plain: 'text-ink-1',
  brand: 'text-brand-strong',
  danger: 'text-danger'
};

function Cell({ cell }: { readonly cell: ResultCell }) {
  return (
    <div
      data-slot='fact-cell'
      data-cell={cell.key}
      className='grid content-start gap-0.5 border-line px-5 first:pl-0 [&+&]:border-l'
    >
      <dt className='text-label font-semibold text-ink-2'>{cell.label}</dt>
      <dd className={cn('text-title font-bold tabular-nums', TONE[cell.tone])}>{cell.value}</dd>
      {cell.sub === null ? null : (
        <dd className='text-label text-ink-2 tabular-nums'>{cell.sub}</dd>
      )}
    </div>
  );
}

export function FactsPanel({ view }: { readonly view: FactsView }) {
  return (
    <section
      aria-label='공고 사실'
      data-slot='facts-panel'
      className='grid gap-4 rounded-panel bg-card px-7 py-5'
    >
      <dl className='grid grid-cols-2 gap-y-3 border-b border-line pb-4 lg:grid-cols-4'>
        {view.cells.map((cell) => (
          <Cell key={cell.key} cell={cell} />
        ))}
      </dl>
      <dl className='grid gap-x-8 gap-y-2 sm:grid-cols-2 lg:grid-cols-3'>
        {view.facts.map((fact) => (
          <div key={fact.label} className='grid grid-cols-[5.5rem_minmax(0,1fr)] items-baseline'>
            <dt className='text-label text-ink-2'>{fact.label}</dt>
            <dd
              className={cn(
                'truncate text-label tabular-nums',
                fact.value === '모름' ? 'text-ink-2' : 'font-semibold'
              )}
              title={fact.value}
            >
              {fact.value}
            </dd>
          </div>
        ))}
        {view.awardRule === null ? null : (
          <div className='grid grid-cols-[5.5rem_minmax(0,1fr)] items-baseline sm:col-span-2 lg:col-span-3'>
            <dt className='text-label text-ink-2'>낙찰 조건</dt>
            <dd className='text-label font-semibold'>{view.awardRule}</dd>
          </div>
        )}
      </dl>
    </section>
  );
}
