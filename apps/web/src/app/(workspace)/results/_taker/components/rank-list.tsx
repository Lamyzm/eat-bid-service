/** @module 책임: 펼친 칸 왼쪽의 순위를 그린다. 줄을 누르면 오른쪽 판이 그 업체의 공고로 바뀐다. */
'use client';

import type { RefCallback } from 'react';

import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';

import type { FullRank } from '../utils/present-full-ranking';

export function RankList({
  rows,
  pickedId,
  listRef,
  onPick
}: {
  readonly rows: readonly FullRank[];
  readonly pickedId: string | null;
  readonly listRef: RefCallback<HTMLElement>;
  readonly onPick: (supplierPartyId: string) => void;
}) {
  return (
    <ol
      ref={listRef}
      className='-mx-1 grid min-h-0 flex-1 auto-rows-min gap-1.25 overflow-y-auto overscroll-contain px-1 py-1'
    >
      {rows.map(({ supplierPartyId, rank, name, count, share, mine }) => (
        <li
          key={supplierPartyId}
          className='grid grid-cols-[1.75rem_1fr] items-center text-label font-bold text-tile-ink tabular-nums'
        >
          <span className='font-medium text-tile-sub'>
            {rank}
            <span className='sr-only'>위</span>
          </span>
          <Button
            variant='ghost'
            interaction='quiet'
            data-tile-tone={mine ? 'sky' : undefined}
            aria-pressed={supplierPartyId === pickedId}
            className={cn(
              'relative isolate h-8.5 justify-between gap-2 overflow-hidden rounded-nav px-3 text-label font-bold text-tile-ink hover:text-tile-ink aria-pressed:outline-2.5 aria-pressed:-outline-offset-2 aria-pressed:outline-tile-ink aria-pressed:outline-solid',
              mine ? 'bg-tile-ground hover:bg-tile-ground' : 'bg-tile-track hover:bg-tile-track'
            )}
            onClick={() => onPick(supplierPartyId)}
          >
            <span
              aria-hidden
              className={cn(
                'absolute inset-y-0 left-0 -z-1 rounded-nav',
                mine ? 'bg-tile-track' : 'bg-tile-mark'
              )}
              style={{ width: `${share * 100}%` }}
            />
            <span className='truncate'>
              {name}
              {mine ? <span className='sr-only'> 내 사업장</span> : null}
            </span>
            <span>
              {groupDigits(count)}
              <span className='sr-only'>건</span>
            </span>
          </Button>
        </li>
      ))}
    </ol>
  );
}
