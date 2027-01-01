/** @module 책임: 고치는 대본의 항목 하나(차례 하나나 답 하나)를 번호, 적는 칸, 옮기고 빼는 단추로 그린다(#1693). */
'use client';

import type { ReactNode } from 'react';

import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import type { MoveDirection } from '../hooks/use-item-moves';

const MOVES = [
  { direction: 'up', label: '위로', Icon: Icons.chevronUp },
  { direction: 'down', label: '아래로', Icon: Icons.chevronDown }
] as const;

export interface ItemActions {
  readonly onMove: (index: number, direction: MoveDirection) => void;
  readonly onRemove: (index: number, name: string) => void;
}

interface ScriptItemProps extends ItemActions {
  /** `2번 할 말`처럼 단추 이름에도 쓰는 이름이다. */
  readonly name: string;
  readonly index: number;
  readonly count: number;
  /** 마지막 하나는 뺄 수 없는 목록이 있다. */
  readonly removable: boolean;
  /** 글을 돕는 단추다. 옮기는 단추와 같은 줄에 선다. */
  readonly tools: ReactNode;
  readonly children: ReactNode;
}

export function ScriptItem({
  name,
  index,
  count,
  removable,
  tools,
  onMove,
  onRemove,
  children
}: ScriptItemProps) {
  const canMove = { up: index > 0, down: index < count - 1 };
  return (
    <li data-item={index} className='grid content-start gap-3 rounded-control bg-surface p-3.5'>
      <div className='flex items-center justify-between gap-2'>
        <h3 tabIndex={-1} className='scroll-my-28 text-control font-bold outline-none'>
          {name}
        </h3>
        <div className='-me-1.5 flex gap-1'>
          {MOVES.map(({ direction, label, Icon }) => (
            <Button
              key={direction}
              data-move={direction}
              variant='ghost'
              size='icon'
              className='size-11'
              aria-label={`${name} ${label}`}
              disabled={!canMove[direction]}
              // 맨 끝에 닿은 단추도 초점은 지킨다. 키보드로 이어 누르던 자리를 잃지 않는다.
              focusableWhenDisabled
              onClick={() => onMove(index, direction)}
            >
              <Icon aria-hidden />
            </Button>
          ))}
          {removable ? (
            <Button
              variant='ghost'
              className='h-11 text-control text-ink-2'
              onClick={() => onRemove(index, name)}
            >
              빼기
              <span className='sr-only'> {name}</span>
            </Button>
          ) : null}
        </div>
      </div>
      {children}
      <div className='flex flex-wrap items-center gap-2'>{tools}</div>
    </li>
  );
}
