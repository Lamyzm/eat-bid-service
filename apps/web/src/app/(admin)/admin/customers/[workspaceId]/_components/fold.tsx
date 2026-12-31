/** @module 책임: 고객 한 명 화면에서 긴 목록을 접어 두는 한 줄(이름과 화살표)과 펼친 내용을 그린다. 펼친 뒤에도 단추가 남아 초점이 제자리에 있다. */
'use client';

import type { ReactNode } from 'react';

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/ui/collapsible';
import { Icons } from '@/shared/ui/icons';

export function Fold({
  label,
  children
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <Collapsible className='text-label'>
      <CollapsibleTrigger className='group/fold flex min-h-7 items-center gap-1 rounded-control text-left text-ink-3 tabular-nums outline-none hover:text-ink-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand'>
        {label}
        <Icons.chevronDown
          aria-hidden
          className='size-3.5 shrink-0 transition-transform group-data-[panel-open]/fold:rotate-180'
        />
      </CollapsibleTrigger>
      <CollapsibleContent className='pt-1'>{children}</CollapsibleContent>
    </Collapsible>
  );
}
