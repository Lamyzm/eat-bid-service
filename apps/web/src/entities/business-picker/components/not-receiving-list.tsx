/**
 * @module 책임: 사업장 목록 아래 `값 안 받는 곳 N곳` 접은 줄과 그 안의 고를 수 없는 사업장 줄(값 `–`, 까닭은 hover 팁·숨은 글)을 그린다.
 */
'use client';

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/ui/collapsible';
import { Icons } from '@/shared/ui/icons';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';

import type { NotReceivingBusinessView } from '../utils/present-business-options';

interface NotReceivingListProps {
  readonly label: string;
  readonly businesses: readonly NotReceivingBusinessView[];
}

export function NotReceivingList({ label, businesses }: NotReceivingListProps) {
  return (
    <Collapsible>
      <CollapsibleTrigger className='group/fold flex h-row w-full items-center justify-between rounded-row px-2.5 text-table font-semibold text-ink-3 outline-none hover:bg-press hover:text-ink-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand'>
        {label}
        <Icons.chevronDown
          aria-hidden
          className='size-3.5 shrink-0 transition-transform group-data-[panel-open]/fold:rotate-180'
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul aria-label={label}>
          {businesses.map((business) => (
            <li key={business.businessId}>
              <NotReceivingRow business={business} />
            </li>
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
}

const ROW = 'flex h-row items-center justify-between gap-4 px-2.5 text-table text-ink-3';

function NotReceivingRow({ business }: { readonly business: NotReceivingBusinessView }) {
  const content = (
    <>
      <span className='truncate font-semibold'>
        {business.name}
        {business.reason === null ? null : <span className='sr-only'> · {business.reason}</span>}
      </span>
      <span aria-hidden='true'>–</span>
    </>
  );
  if (business.reason === null) return <div className={ROW}>{content}</div>;
  return (
    <Tooltip>
      {/* 고를 수 없는 줄이라 초점을 받지 않는다. 까닭은 숨은 글로 늘 읽히고, 팁은 마우스 쓰는 사람을 위한 같은 글이다. */}
      <TooltipTrigger render={<div />} className={ROW}>
        {content}
      </TooltipTrigger>
      <TooltipContent variant='kit' side='left'>
        {business.reason}
      </TooltipContent>
    </Tooltip>
  );
}
