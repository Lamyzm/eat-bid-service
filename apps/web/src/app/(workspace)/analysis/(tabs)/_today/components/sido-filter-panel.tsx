/**
 * @module 책임: 오늘 시도별 새 공고 판 — 시도 지도(이름표 없음)·9×2 시도 목록·사분위 범례 — 을 그리고, 지도나 목록에서 시도를 누르면 두 칸을
 * 그 시도로 거른다(다시 누르면 풂). 판 폭은 내용에서 멈춘다(판 꼴 CSS).
 */
'use client';

import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';

import { SidoLegend } from '@/app/(workspace)/analysis/(tabs)/_components/sido-legend';
import { SidoMap } from '@/app/(workspace)/analysis/(tabs)/_components/sido-map';
import type { TodaySidosView } from '../utils/present-today-sidos';

export function SidoFilterPanel({
  view,
  onToggle,
  onClear
}: {
  readonly view: TodaySidosView;
  readonly onToggle: (id: string) => void;
  readonly onClear: () => void;
}) {
  const selected = view.items.find((item) => item.selected)?.id ?? null;
  return (
    <section
      aria-labelledby='today-sido-title'
      className='today-map rounded-panel bg-panel px-5 py-4 shadow-panel'
    >
      <div className='flex h-chip items-center justify-between gap-3 pb-3'>
        <h2 id='today-sido-title' className='text-label font-bold text-ink-1'>
          시도별 새 공고
        </h2>
        {selected === null ? null : (
          <Button variant='chip-brand' size='chip' onClick={onClear}>
            {view.selectedName} 거름 풀기
          </Button>
        )}
      </div>
      <div className='today-map-inner'>
        <div className='today-map-figure'>
          <SidoMap
            shapes={view.shapes}
            selected={selected}
            onSelect={onToggle}
            label='시도별 새 공고 지도. 시도를 고르면 두 칸이 그 시도 공고로 바뀌어요.'
          />
          <SidoLegend steps={view.legend} label='색깔별 새 공고 수' />
        </div>
        <ul aria-label='시도' className='today-sido-list m-0 list-none p-0'>
          {view.items.map((item) => (
            <li key={item.id} className='border-b border-line'>
              <button
                type='button'
                aria-pressed={item.selected}
                onClick={() => onToggle(item.id)}
                className={cn(
                  'flex h-8 w-full items-center justify-between gap-3 rounded-row px-1 text-table outline-none hover:bg-press focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                  item.selected && 'bg-brand-weak font-semibold text-brand-strong'
                )}
              >
                <span className='font-semibold'>{item.name}</span>
                <span className='tabular-nums'>{item.countText}</span>
              </button>
            </li>
          ))}
          {view.unknownText === null ? null : (
            <li className='flex h-8 items-center px-1 text-table text-ink-3'>{view.unknownText}</li>
          )}
        </ul>
      </div>
    </section>
  );
}
