/**
 * @module 책임: 성적 화면의 말 하나 옆에 `?` 단추를 두고 그 말의 뜻을 눌러 여는 판으로 그린다. 화면 맨 아래 접기 하나에 뜻을 모으면
 * 숫자를 보던 눈이 화면 끝까지 갔다 와야 해서 말 옆에 둔다(#981). 마우스를 올려 여는 꼴은 터치에서 열 수 없어 쓰지 않는다.
 */
'use client';

import type { ReactNode } from 'react';

import { Icons } from '@/shared/ui/icons';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';

export function TermHelp({
  term,
  side = 'bottom',
  children
}: {
  /** 판이 열리는 쪽이다. 표 머리는 아래로 열면 풀이하는 숫자를 판이 가려 위로 연다. */
  readonly side?: 'top' | 'bottom';
  /** 풀이하는 말이다. 단추와 판의 접근 가능한 이름이 된다. */
  readonly term: string;
  readonly children: ReactNode;
}) {
  const name = `${term} 풀이`;
  return (
    <Popover>
      {/* 누르는 자리는 24px이고 터치에서는 44px이다. 줄 높이를 늘리지 않게 위아래를 당긴다. 종이에서는 누를 수 없어 인쇄에서 뺀다. */}
      <PopoverTrigger
        appearance='plain'
        aria-label={name}
        data-slot='term-help'
        className='relative -my-1 pointer-coarse:after:absolute pointer-coarse:after:-inset-2.5 inline-grid size-6 shrink-0 cursor-pointer place-items-center rounded-full align-middle text-ink-2 outline-none hover:bg-press hover:text-ink-1 focus-visible:ring-3 focus-visible:ring-ring/50 aria-expanded:bg-press aria-expanded:text-ink-1 print:hidden'
      >
        <Icons.help aria-hidden className='size-4' />
      </PopoverTrigger>
      <PopoverContent
        variant='kit'
        side={side}
        aria-label={name}
        className='w-64 p-3 text-start text-label font-medium text-ink-1'
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}
