/** @module 책임: 이 공고에 넣지 않은 내 사업장을 세고, 누르면 이름을 보인다. 이름을 누르면 화면의 기준 사업장이 된다. 모두 넣었으면 단추도 없다. */
'use client';

import { useState } from 'react';

import { Button } from '@/shared/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';
import { formatCount } from '@/shared/lib/number-format';

import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';

export function NotBid({
  businesses,
  standingId,
  onPick
}: {
  readonly businesses: readonly OwnBusiness[];
  readonly standingId: string | null;
  readonly onPick: (businessId: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  if (businesses.length === 0) return null;
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger
        appearance='bare'
        className='inline-flex h-9 shrink-0 cursor-pointer items-center gap-1 rounded-row bg-press px-3 text-table font-bold whitespace-nowrap text-ink-1 hover:bg-line'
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
            <li key={businessId}>
              <Button
                variant='ghost'
                aria-pressed={businessId === standingId}
                className='h-auto w-full justify-start rounded-row px-2 py-1.5 text-label font-medium text-ink-1 aria-pressed:bg-brand-weak aria-pressed:font-bold'
                onClick={() => {
                  onPick(businessId);
                  setIsOpen(false);
                }}
              >
                <span className='truncate'>{name}</span>
              </Button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
