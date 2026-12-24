/** @module 책임: 같은 날 이 학교의 다른 공고로 옮겨 가는 목록을 연다. 다른 공고가 없으면 단추도 없다. */
'use client';

import Link from 'next/link';

import { buildAuctionRoute } from '@/routing/auction';
import { formatValuePercent } from '@/shared/lib/number-format';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';

import { HEADER_TRIGGER } from '@/app/(workspace)/auctions/[auctionId]/_utils/header-trigger';
import { clockText } from '@/app/(workspace)/auctions/[auctionId]/_utils/clock-text';
import { itemText } from '@/app/(workspace)/auctions/[auctionId]/_utils/notice';
import { wonText } from '@/app/(workspace)/auctions/[auctionId]/_utils/won';
import { useSameDay } from '../hooks/use-same-day';

export function OtherNotices() {
  const rounds = useSameDay();
  if (rounds.length === 0) return null;
  return (
    <Popover>
      <PopoverTrigger appearance='bare' className={HEADER_TRIGGER}>
        다른 공고
      </PopoverTrigger>
      <PopoverContent variant='kit' align='end' className='w-80 p-3' aria-label='다른 공고'>
        <h2 className='px-2 pb-1.5 text-label font-bold text-ink-1'>같은 날 이 학교 공고</h2>
        <ul>
          {rounds.map((round) => (
            <li key={round.auctionId}>
              <Link
                href={buildAuctionRoute({ auctionId: round.auctionId })}
                className='flex items-baseline justify-between gap-3 rounded-row px-2 py-2.5 text-label hover:bg-press'
              >
                <span className='min-w-0'>
                  <b className='block truncate text-ink-1'>{itemText(round.items)}</b>
                  <span className='text-table text-ink-3 tabular-nums'>
                    {clockText(round.openedAt)} 개찰, {wonText(round.baseAmount)}
                  </span>
                </span>
                <span className='shrink-0 font-semibold text-ink-1 tabular-nums'>
                  {round.win === null ? '낙찰 없음' : formatValuePercent(round.win.rate.text)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
