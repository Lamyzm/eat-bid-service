/** @module 책임: 고치는 대본의 항목 목록 하나에 제목, 항목, 더하기 단추를 그린다. 넓으면 항목을 두 줄로 나눠 적는 칸이 옆으로 늘어나지 않게 한다(#1693). */
'use client';

import type { MouseEventHandler, ReactNode, Ref } from 'react';

import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import type { Removed } from '../hooks/use-item-moves';
import { RemovedItem } from './removed-item';

interface ItemListProps {
  readonly id: string;
  readonly title: string;
  readonly headingRef?: Ref<HTMLHeadingElement>;
  readonly listRef: Ref<HTMLElement>;
  /** 목록 안의 누름을 단추보다 먼저 받는다. */
  readonly onPressCapture: MouseEventHandler;
  readonly addLabel: string;
  /** 더 적을 수 없는 수에 닿았다. */
  readonly full: boolean;
  readonly onAdd: () => void;
  readonly removed: Removed | null;
  /** 항목 하나가 배열의 하나다. 뺀 자리를 그 사이에 끼운다. */
  readonly children: readonly ReactNode[];
}

export function ItemList({
  id,
  title,
  headingRef,
  listRef,
  onPressCapture,
  addLabel,
  full,
  onAdd,
  removed,
  children
}: ItemListProps) {
  const items =
    removed === null
      ? children
      : children.toSpliced(
          removed.index,
          0,
          <RemovedItem key='removed' name={removed.name} onUndo={removed.undo} />
        );
  return (
    <section
      ref={listRef}
      aria-labelledby={id}
      onClickCapture={onPressCapture}
      className='@container/items grid content-start gap-3 rounded-panel bg-panel p-4.5 shadow-panel'
    >
      <h2
        id={id}
        ref={headingRef}
        tabIndex={-1}
        className='text-section font-extrabold tracking-tight outline-none'
      >
        {title}
      </h2>
      <ol className='grid items-start gap-3 @5xl/items:grid-cols-2'>{items}</ol>
      <Button
        data-add
        variant='outline'
        className='h-11 justify-self-start'
        disabled={full}
        focusableWhenDisabled
        onClick={onAdd}
      >
        <Icons.add aria-hidden />
        {addLabel}
      </Button>
    </section>
  );
}
