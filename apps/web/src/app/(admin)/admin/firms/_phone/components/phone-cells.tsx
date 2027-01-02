/** @module 책임: 출처마다의 번호 칸을 흰 판 하나에 가는 선으로 나누어 세운다. 좁으면 한 열, 보통은 두 열이다(#1685). */
'use client';

import { useEffect, useRef } from 'react';

import { cn } from '@/shared/lib/cn';
import { Skeleton } from '@/shared/ui/skeleton';

import type { PhoneCommands } from '../hooks/use-phone-commands';
import type { PhoneDrafts } from '../hooks/use-phone-drafts';
import { STANDING_SOURCES } from '../utils/phone-source';
import { hasChosen, type PhoneCell } from '../utils/present-phones';
import { PhoneCellItem } from './phone-cell';

/** 칸이 왼쪽과 위에 선을 긋고 판의 가장자리로 한 줄씩 밀려나, 칸의 수와 열의 수가 달라도 안쪽 선만 남는다. */
const PHONE_CELLS =
  'grid auto-rows-fr overflow-hidden *:-ms-px *:-mt-px *:min-h-29 *:border-s *:border-t *:border-line @xl/phones:grid-cols-2';
/** 늘 서는 칸보다 많아도 두 줄에 세워, 전화할 곳에서 판이 높아지지 않게 한다. */
const MORE_CELLS = '@2xl/phones:grid-cols-3 @2xl/phones:*:px-3 @3xl/phones:*:px-4';

interface PhoneCellsProps {
  readonly cells: readonly PhoneCell[];
  readonly commands: PhoneCommands;
  readonly drafts: PhoneDrafts;
  readonly className?: string;
}

export function PhoneCells({ cells, commands, drafts, className }: PhoneCellsProps) {
  const list = useRef<HTMLUListElement>(null);
  const shown = useRef(cells.length);
  // 지우면 칸째 사라지는 출처가 있다. 그때 초점이 화면 맨 위로 가지 않게 남은 칸들로 옮긴다.
  useEffect(() => {
    const fewer = cells.length < shown.current;
    shown.current = cells.length;
    if (fewer && document.activeElement === document.body) {
      list.current?.focus({ preventScroll: true });
    }
  }, [cells.length]);
  // 아직 전화에 쓸 번호가 없을 때만 고르는 단추를 앞세운다. 이미 골랐으면 전화하기가 이 화면의 첫 할 일이다.
  const choosing = !hasChosen(cells);
  return (
    <ul
      ref={list}
      aria-label='번호 칸'
      tabIndex={-1}
      className={cn(
        PHONE_CELLS,
        cells.length > STANDING_SOURCES.size && MORE_CELLS,
        'outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset',
        className
      )}
    >
      {cells.map((cell) => (
        <PhoneCellItem
          key={cell.source.kind}
          cell={cell}
          commands={commands}
          drafts={drafts}
          choosing={choosing}
        />
      ))}
    </ul>
  );
}

/** 늘 서는 칸의 자리를 선까지 그대로 잡는다. */
export function PhoneCellsSkeleton({ className }: { readonly className?: string }) {
  return (
    <div aria-hidden className={cn(PHONE_CELLS, className)}>
      {Array.from({ length: STANDING_SOURCES.size }, (_, index) => (
        <div key={index} className='grid content-start gap-2.5 px-4 py-3'>
          <Skeleton className='h-5 w-24' />
          <Skeleton className='h-10 w-full rounded-control' />
        </div>
      ))}
    </div>
  );
}
