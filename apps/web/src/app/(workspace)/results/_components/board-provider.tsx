/** @module 책임: 결과 칸에 고정된 사실(계정 범위, 이번 달과 처음 여는 달, 업체 화면 공개 여부)을 나눠 주는 client 껍데기다. 서버가 읽은 값을 context에 얹기만 한다. */
'use client';

import type { ReactNode } from 'react';

import { BoardScopeContext, type BoardScope } from '../_hooks/use-board-scope';

export function BoardProvider({
  value,
  children
}: {
  readonly value: BoardScope;
  readonly children: ReactNode;
}) {
  return <BoardScopeContext value={value}>{children}</BoardScopeContext>;
}
