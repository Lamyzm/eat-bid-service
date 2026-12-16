/**
 * @module 책임: 값 칸 아래 `다른 사업장 N곳` 접은 목록(사업장마다 이름과 값 칸 한 줄)을 그린다.
 */
'use client';

import { BidValueCell } from '@/entities/bid-value-cell/components/bid-value-cell';
import { formatCount } from '@/shared/lib/number-format';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/ui/collapsible';
import { Icons } from '@/shared/ui/icons';

import type { RailBusiness } from '../utils/value-rail-view';

export function OtherBusinesses({ businesses }: { readonly businesses: readonly RailBusiness[] }) {
  if (businesses.length === 0) return null;
  return (
    <Collapsible className='grid gap-1'>
      <CollapsibleTrigger className='group flex h-row w-full items-center justify-between rounded-row px-1 text-label font-semibold text-ink-1 hover:bg-press focus-visible:outline-2 focus-visible:outline-brand'>
        다른 사업장 {formatCount(businesses.length, '곳')}
        <Icons.chevronDown
          aria-hidden
          className='size-4 text-ink-3 transition-transform group-data-panel-open:rotate-180'
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className='grid gap-1 px-1 pb-1'>
          {businesses.map((business) => (
            <li
              key={business.businessId}
              className='flex min-w-0 items-center justify-between gap-3'
            >
              <BidValueCell
                cell={business.cell}
                name={business.name}
                model={business.models?.selectedName ?? null}
                className='w-full justify-between'
              />
            </li>
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
}
