/** @module 책임: 보일 자료가 없는 칸의 표본을 그린다. 자리와 높이는 그대로이고 숫자 0과 까닭만 남는다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { TileCaption, TileNumber } from '@/shared/ui/expand-board/tile-face';

const EmptyFull = lazyFull(() => import('./empty-full'));

export function EmptyTile() {
  return (
    <BoardTile
      id='empty'
      title='이번 달 낙찰'
      tone='amber'
      onIntent={EmptyFull.preload}
      full={<EmptyFull />}
    >
      <TileNumber unit='건'>0</TileNumber>
      <TileCaption>이번 달 낙찰이 없어요</TileCaption>
    </BoardTile>
  );
}
