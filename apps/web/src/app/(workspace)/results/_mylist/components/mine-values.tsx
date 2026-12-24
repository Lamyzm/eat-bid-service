/** @module 책임: 한 공고에 넣은 내 값을 두 곳까지 적고 나머지는 몇 곳인지 적는다. 낙찰값에 가까운 값이 먼저다. */
'use client';

import type { ResultAuctionRowWire } from '@eatbid/contracts/api/v1/me';

import { cn } from '@/shared/lib/cn';
import { formatCount, formatValuePercent } from '@/shared/lib/number-format';

import { useBoardBusinesses } from '@/app/(workspace)/results/_hooks/use-board-businesses';

const SHOWN = 2;

export function MineValues({ mine }: { readonly mine: ResultAuctionRowWire['mine'] }) {
  const { businesses, nameOf } = useBoardBusinesses();
  return (
    <>
      {mine.slice(0, SHOWN).map(({ businessId, value, result }) => (
        <span key={businessId} className='flex items-baseline justify-end gap-1.5'>
          {businesses.length === 1 ? null : (
            <span className='truncate text-table font-medium text-ink-3 @max-xl/table:hidden'>
              {nameOf(businessId)}
            </span>
          )}
          <span
            className={cn(
              'shrink-0',
              result === 'won' || result === 'above-floor' ? 'text-brand-strong' : 'text-ink-3'
            )}
          >
            {value === null ? '–' : formatValuePercent(value.rate.value)}
          </span>
        </span>
      ))}
      {mine.length > SHOWN ? (
        <span className='block text-table font-medium text-ink-3'>
          외 {formatCount(mine.length - SHOWN, '곳')}
        </span>
      ) : null}
    </>
  );
}
