/**
 * @module 책임: 홈의 판 하나 — 머리 줄과 펼침판 — 를 세우고, 사업장을 바꾸는 동안 앞 숫자를 흐리게 보여 새 숫자를 받는 중임을 알린다. 새 결과가
 * 반영되면 숫자를 다시 읽게 한다. 칸은 `page.tsx`가 넣는다.
 */
'use client';

import type { ReactNode } from 'react';

import { BoardScreen } from '@/shared/ui/expand-board/board-layout';
import { ExpandBoard } from '@/shared/ui/expand-board/expand-board';

import { useHome } from '../_hooks/use-home';
import { useHomeRefresh } from '../_hooks/use-home-refresh';
import { HomeHeader } from './home-header';

export function HomeBoard({ children }: { readonly children: ReactNode }) {
  const state = useHome();
  useHomeRefresh(state.kind === 'ready' ? state.value.basis.roundSummaryBuildId : null);
  const refreshing = state.kind === 'ready' && state.refreshing;
  return (
    <BoardScreen header={<HomeHeader />}>
      <div
        aria-busy={refreshing}
        className='contents [&_[data-slot=tile-face]]:transition-opacity aria-busy:[&_[data-slot=tile-face]]:opacity-60'
      >
        <ExpandBoard label='홈'>{children}</ExpandBoard>
      </div>
    </BoardScreen>
  );
}
