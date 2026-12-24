/** @module 책임: 공고 상세의 판 하나 — 머리 줄과 펼침판 — 를 세운다. 칸은 `page.tsx`가 넣는다. */
'use client';

import type { ReactNode } from 'react';

import { BoardScreen } from '@/shared/ui/expand-board/board-layout';
import { ExpandBoard } from '@/shared/ui/expand-board/expand-board';

import { AuctionHeader } from './auction-header';

export function AuctionBoard({ children }: { readonly children: ReactNode }) {
  return (
    <BoardScreen header={<AuctionHeader />}>
      <ExpandBoard label='공고 상세'>{children}</ExpandBoard>
    </BoardScreen>
  );
}
