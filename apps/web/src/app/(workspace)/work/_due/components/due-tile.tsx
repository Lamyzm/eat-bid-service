/** @module 책임: `오늘 마감` 칸을 판에 놓는다. */
'use client';

import type { ReactNode } from 'react';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/work/_components/read-face';
import { useNoticeSummary } from '@/app/(workspace)/work/_hooks/use-notice-summary';
import { DUE_TILE } from '../utils/tile';
import { DueFace } from './due-face';

const DueFull = lazyFull(() => import('./due-full'));

/** `list`는 펼쳤을 때 오른쪽에 서는 공고 목록이다. */
export function DueTile({ list }: { readonly list: ReactNode }) {
  const state = useNoticeSummary();
  return (
    <BoardTile
      {...DUE_TILE}
      fullTitle='마감 날짜'
      onIntent={DueFull.preload}
      phoneFlow
      full={<DueFull list={list} />}
    >
      <ReadFace state={state}>{(summary) => <DueFace summary={summary} />}</ReadFace>
    </BoardTile>
  );
}
