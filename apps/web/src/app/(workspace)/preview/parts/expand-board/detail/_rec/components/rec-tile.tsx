/** @module 책임: `eatbid 값이었다면 낙찰` 칸의 기본 모습(건수와 값 방식 비교)을 그리고 펼친 모습을 누를 때 받게 한다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { WinBoxes } from './win-boxes';

const RecFull = lazyFull(() => import('./rec-full'));

export function RecTile() {
  return (
    <BoardTile
      id='rec'
      title='eatbid 값이었다면 낙찰'
      tone='teal'
      onIntent={RecFull.preload}
      full={<RecFull />}
    >
      <TileNumber size='fact' unit='건'>
        1
      </TileNumber>
      <TileCaption>이 학교 육류 12건 중</TileCaption>
      <TileFigure>
        <WinBoxes />
      </TileFigure>
    </BoardTile>
  );
}
