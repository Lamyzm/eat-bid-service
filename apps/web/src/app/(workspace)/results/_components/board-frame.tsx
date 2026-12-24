/** @module 책임: 결과의 판 하나 — 머리 줄과 펼침판 — 를 세우고, 새 결과가 반영되면 숫자를 다시 읽게 한다. 칸은 `page.tsx`가 넣는다. */
'use client';

import type { ReactNode } from 'react';

import { BoardScreen } from '@/shared/ui/expand-board/board-layout';
import { ExpandBoard } from '@/shared/ui/expand-board/expand-board';

import { useBoardRefresh } from '../_hooks/use-board-refresh';
import { BoardHeader } from './board-header';

export function BoardFrame({ children }: { readonly children: ReactNode }) {
  useBoardRefresh();
  return (
    <BoardScreen header={<BoardHeader />}>
      <ExpandBoard label='결과'>{children}</ExpandBoard>
    </BoardScreen>
  );
}
