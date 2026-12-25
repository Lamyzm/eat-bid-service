/** @module 책임: 그림 자리 윗줄에 그림에 없는 공고로 가는 단추, 범례, 순서, 그림과 표 바꾸기를 놓는다. 그림과 표가 같은 줄을 쓴다. */
'use client';

import type { ReactNode } from 'react';

import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { Segments } from '@/shared/ui/segments';

import type { DaySort, DayView } from '../_utils/day-view';
import { hiddenText } from '../_utils/hidden-words';

export type Pane = 'picture' | 'table';

const SORTS = [
  { value: 'floor', label: '하한 낮은 순' },
  { value: 'bidders', label: '업체 적은 순' }
] as const satisfies readonly { readonly value: DaySort; readonly label: string }[];
const PANES = [
  { value: 'picture', label: '그림' },
  { value: 'table', label: '표' }
] as const satisfies readonly { readonly value: Pane; readonly label: string }[];

export function DayBar({
  view,
  pane,
  legend,
  onSort,
  onPane,
  onHidden
}: {
  readonly view: DayView;
  readonly pane: Pane;
  readonly legend: ReactNode;
  readonly onSort: (sort: DaySort) => void;
  readonly onPane: (pane: Pane) => void;
  /** 그림에 없는 공고를 표에서 본다. */
  readonly onHidden: () => void;
}) {
  const hidden = hiddenText(view);
  return (
    <div data-slot='day-bar'>
      <div className='shrink-0 max-md:order-3 md:w-65'>
        {hidden === null ? null : (
          <Button
            variant='ghost'
            size='sm'
            onClick={onHidden}
            className='h-8.5 gap-0.5 rounded-cta px-2.5 text-control font-semibold text-tile-sub hover:bg-tile-line hover:text-ink-1'
          >
            {hidden}
            <Icons.chevronRight aria-hidden />
          </Button>
        )}
      </div>
      <div className='min-w-0 flex-1 max-md:order-4'>{pane === 'picture' ? legend : null}</div>
      <Segments
        label='순서'
        options={SORTS}
        value={view.sort}
        onPick={onSort}
        className='bg-tile-line max-md:order-1'
      />
      <Segments
        label='보는 꼴'
        options={PANES}
        value={pane}
        onPick={onPane}
        className='bg-tile-line max-md:order-2'
      />
    </div>
  );
}
