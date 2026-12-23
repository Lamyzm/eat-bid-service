/** @module 책임: 홈의 판 하나 — 머리 줄과 펼침판 — 를 세우고, 새 결과가 반영되거나 날이 바뀌면 숫자를 다시 읽게 한다. 칸은 `page.tsx`가 넣는다. */
'use client';

import type { ReactNode } from 'react';

import { BoardScreen } from '@/shared/ui/expand-board/board-layout';
import { ExpandBoard } from '@/shared/ui/expand-board/expand-board';

import { useHome } from '../_hooks/use-home';
import { useHomeRefresh } from '../_hooks/use-home-refresh';
import { HomeHeader } from './home-header';

export function HomeBoard({ children }: { readonly children: ReactNode }) {
  const state = useHome();
  useHomeRefresh(state.kind === 'ready' ? state.value : null);
  return (
    <BoardScreen header={<HomeHeader />}>
      <ExpandBoard label='홈'>{children}</ExpandBoard>
    </BoardScreen>
  );
}
