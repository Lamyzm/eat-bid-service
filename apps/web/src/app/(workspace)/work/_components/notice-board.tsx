/** @module 책임: 넣을 공고의 판 하나 — 머리 줄과, 목록이 늘 펼쳐져 있는 펼침판 — 를 세우고, 새 공고가 반영되면 다시 읽게 한다. 칸은 `page.tsx`가 넣는다. */
'use client';

import type { ReactNode } from 'react';

import { BoardScreen } from '@/shared/ui/expand-board/board-layout';
import { ExpandBoard } from '@/shared/ui/expand-board/expand-board';

import { useNoticeRefresh } from '../_hooks/use-notice-refresh';
import { NoticeHeader } from './notice-header';

export function NoticeBoard({
  base,
  inner,
  pass,
  children
}: {
  /** 다른 칸을 열지 않은 동안 펼쳐져 있는 칸과, 그 밖에 펼칠 수 있는 칸의 이름이다. */
  readonly base: { readonly id: string; readonly others: readonly string[] };
  /** 열린 칸 안에서만 뜻이 있는 주소 값의 이름이다. */
  readonly inner: readonly string[];
  readonly pass: ReactNode;
  readonly children: ReactNode;
}) {
  useNoticeRefresh();
  return (
    <BoardScreen header={<NoticeHeader pass={pass} />}>
      <ExpandBoard label='넣을 공고' base={base} inner={inner}>
        {children}
      </ExpandBoard>
    </BoardScreen>
  );
}
