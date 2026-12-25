/** @module 책임: 칩을 한 줄에 세우고, 넘치면 앞뒤로 넘기는 단추를 줄 끝에 띄운다. 단추가 뜨고 져도 칩과 표의 자리는 그대로다. */
'use client';

import type { ReactNode } from 'react';

import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import { useRowScroll } from '../hooks/use-row-scroll';

export function ChipRow({ children }: { readonly children: ReactNode }) {
  const { row, first, last, hidden, turnPage } = useRowScroll();
  return (
    <div data-slot='notices-chip-row'>
      <div
        ref={row}
        data-slot='notices-chips'
        data-before={hidden.before || undefined}
        data-after={hidden.after || undefined}
        role='group'
        aria-label='조건'
      >
        <i ref={first} aria-hidden data-slot='chips-end' />
        {children}
        <i ref={last} aria-hidden data-slot='chips-end' />
      </div>
      {hidden.before ? (
        <TurnButton side='before' label='앞 조건 보기' onClick={() => turnPage(-1)} />
      ) : null}
      {hidden.after ? (
        <TurnButton side='after' label='다음 조건 보기' onClick={() => turnPage(1)} />
      ) : null}
    </div>
  );
}

/** 자판으로는 Tab이 칩을 따라 줄을 밀어 주므로 초점 순서에 넣지 않는다. */
function TurnButton({
  side,
  label,
  onClick
}: {
  readonly side: 'before' | 'after';
  readonly label: string;
  readonly onClick: () => void;
}) {
  return (
    <Button
      variant='neutral'
      data-slot='chips-turn'
      data-side={side}
      className='size-8 rounded-full bg-panel p-0 shadow-float hover:bg-press max-lg:hidden'
      tabIndex={-1}
      aria-label={label}
      onClick={onClick}
    >
      {side === 'before' ? <Icons.chevronLeft aria-hidden /> : <Icons.chevronRight aria-hidden />}
    </Button>
  );
}
