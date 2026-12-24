/** @module 책임: 같은 날 이 학교의 공고를 한 줄씩 그린다. 개찰한 공고만 낙찰값과 낙찰 업체를 보인다. */
import Link from 'next/link';

import { buildAuctionRoute } from '@/routing/auction';
import { formatCount, formatValuePercent } from '@/shared/lib/number-format';
import { Icons } from '@/shared/ui/icons';

import { clockText } from '@/app/(workspace)/auctions/[auctionId]/_utils/clock-text';
import { wonText } from '@/app/(workspace)/auctions/[auctionId]/_utils/won';
import type { SameDayNotice } from '../utils/same-day';

export function SameDayList({ notices }: { readonly notices: readonly SameDayNotice[] }) {
  return (
    <ul>
      {notices.map(({ auctionId, items, openedAt, baseAmount, result }) => (
        <li key={auctionId}>
          <Link
            href={buildAuctionRoute({ auctionId })}
            className='flex items-center gap-3 rounded-row px-2 py-2.5 text-label hover:bg-press'
          >
            <span className='min-w-0 flex-1'>
              <b className='block truncate text-ink-1'>{items}</b>
              <span className='text-table text-ink-3 tabular-nums'>
                {clockText(openedAt)} 개찰
                {baseAmount === null ? null : `, 기초금액 ${wonText(baseAmount)}`}
              </span>
            </span>
            {result === null ? null : (
              <span className='max-w-40 shrink-0 text-right tabular-nums'>
                <b className='block text-ink-1'>
                  {result.win === null ? '유찰' : formatValuePercent(result.win.rate.text)}
                </b>
                <span className='block truncate text-table text-ink-3'>
                  {result.win === null ? null : `${result.win.name} 낙찰, `}
                  {formatCount(result.bidderCount, '곳')}
                </span>
              </span>
            )}
            <Icons.chevronRight aria-hidden className='size-4 shrink-0 text-ink-3' />
          </Link>
        </li>
      ))}
    </ul>
  );
}
