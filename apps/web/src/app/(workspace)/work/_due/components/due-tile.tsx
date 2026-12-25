/** @module 책임: `오늘 마감` 칸을 판에 놓는다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/work/_components/read-face';
import { useNoticeSummary } from '@/app/(workspace)/work/_hooks/use-notice-summary';
import { DUE_TILE } from '../utils/tile';
import { DueFace } from './due-face';

const DueFull = lazyFull(() => import('./due-full'));

export function DueTile() {
  const state = useNoticeSummary();
  return (
    <BoardTile
      {...DUE_TILE}
      fullTitle='언제 마감하나'
      onIntent={DueFull.preload}
      full={<DueFull />}
    >
      <ReadFace state={state}>{(summary) => <DueFace summary={summary} />}</ReadFace>
    </BoardTile>
  );
}
