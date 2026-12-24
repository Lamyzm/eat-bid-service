/** @module 책임: 점 그림에 찍을 값(내 값과 방식 넷)을 켜고 끄는 칩과 범례를 그린다. 칩의 도형이 그림의 도형이다. */
'use client';

import { METHOD_NAME, METHODS } from '@/app/(workspace)/results/_utils/methods';
import { MethodShape } from '@/app/(workspace)/results/_components/method-shape';
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group';

import type { Series } from '../utils/paint-scatter';

const SERIES: readonly Series[] = ['mine', ...METHODS];

export function SeriesChips({
  shown,
  onShow
}: {
  readonly shown: ReadonlySet<Series>;
  readonly onShow: (shown: ReadonlySet<Series>) => void;
}) {
  return (
    <>
      <ToggleGroup
        multiple
        aria-label='차트에 찍을 값'
        spacing={1.5}
        value={[...shown]}
        onValueChange={(next) => onShow(new Set(SERIES.filter((series) => next.includes(series))))}
        className='flex-wrap'
      >
        {SERIES.map((series) => (
          <ToggleGroupItem
            key={series}
            value={series}
            className='group/chip h-8 cursor-pointer gap-1.5 rounded-cta border border-line bg-panel px-3 text-label font-bold text-ink-2 hover:bg-panel hover:text-ink-1 aria-pressed:border-brand aria-pressed:bg-brand-weak aria-pressed:text-ink-1 aria-pressed:hover:text-brand-strong max-lg:h-10'
          >
            <svg
              aria-hidden
              viewBox='-8 -8 16 16'
              className='size-4 opacity-40 group-aria-pressed/chip:opacity-100'
            >
              {series === 'mine' ? (
                <circle r={5.5} className='fill-brand' />
              ) : (
                <MethodShape method={series} />
              )}
            </svg>
            {series === 'mine' ? '내 값' : METHOD_NAME[series]}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <p className='ml-auto flex gap-3 text-table font-medium whitespace-nowrap text-ink-2'>
        <span className='flex items-center gap-1.5'>
          <span aria-hidden className='size-2.5 bg-(--eb-tile-amber-mark)' />
          하한부터 낙찰값까지
        </span>
        <span className='flex items-center gap-1.5'>
          <span aria-hidden className='size-2.5 rounded-full border-2 border-ink-3' />
          하한미달
        </span>
      </p>
    </>
  );
}
