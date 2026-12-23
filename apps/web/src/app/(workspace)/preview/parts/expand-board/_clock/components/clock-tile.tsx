/** @module 책임: `다음 개찰까지` 칸 — 다이얼이 숫자를 품은 기본 모습 — 을 그리고 펼친 모습을 누를 때 받게 한다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { OpeningDial } from './opening-dial';

const ClockFull = lazyFull(() => import('./clock-full'));

export function ClockTile() {
  return (
    <BoardTile
      id='clock'
      title='다음 개찰까지'
      fullTitle='오늘 내 공고 34건'
      tone='blue'
      onIntent={ClockFull.preload}
      full={<ClockFull />}
    >
      <TileNumber asideOnly>18분</TileNumber>
      <TileFigure>
        <OpeningDial />
      </TileFigure>
    </BoardTile>
  );
}
