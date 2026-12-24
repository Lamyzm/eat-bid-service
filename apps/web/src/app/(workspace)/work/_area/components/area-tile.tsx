/** @module 책임: `참가 제한 지역` 칸을 판에 놓는다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/work/_components/read-face';
import { useNoticeSummary } from '@/app/(workspace)/work/_hooks/use-notice-summary';
import { AREA_TILE } from '../utils/tile';
import { AreaFace } from './area-face';

const AreaFull = lazyFull(() => import('./area-full'));

export function AreaTile() {
  const state = useNoticeSummary();
  return (
    <BoardTile {...AREA_TILE} onIntent={AreaFull.preload} full={<AreaFull />}>
      <ReadFace state={state}>{(summary) => <AreaFace summary={summary} />}</ReadFace>
    </BoardTile>
  );
}
