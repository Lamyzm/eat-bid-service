/** @module 책임: 이 공고에 넣지 않은 내 사업장을 세고, 누르면 이름을 보인다. 모두 넣었으면 단추도 없다. */
'use client';

import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';
import { formatCount } from '@/shared/lib/number-format';

import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';

export function NotBid({ businesses }: { readonly businesses: readonly OwnBusiness[] }) {
  if (businesses.length === 0) return null;
  return (
    <Popover>
      <PopoverTrigger
        appearance='bare'
        className='inline-flex h-9 cursor-pointer items-center gap-1 rounded-row bg-press px-3 text-table font-bold text-ink-1 hover:bg-line'
      >
        안 넣음 {formatCount(businesses.length, '곳')}
      </PopoverTrigger>
      <PopoverContent
        variant='kit'
        align='start'
        className='w-60 p-3'
        aria-label='넣지 않은 사업장'
      >
        <h3 className='px-2 pb-1.5 text-label font-bold text-ink-1'>넣지 않은 사업장</h3>
        <ul>
          {businesses.map(({ businessId, name }) => (
            <li key={businessId} className='truncate px-2 py-1.5 text-label text-ink-1'>
              {name}
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
