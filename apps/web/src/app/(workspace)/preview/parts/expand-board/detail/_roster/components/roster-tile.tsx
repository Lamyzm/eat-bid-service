/** @module 책임: 이 공고에서 내 순위 칸의 기본 모습(등수, 낙찰과 차이, 돋보기)을 그리고 펼친 모습을 누를 때 받게 한다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { BidStrip } from './bid-strip';
import { NearLens } from './near-lens';

const RosterFull = lazyFull(() => import('./roster-full'));

export function RosterTile() {
  return (
    <BoardTile
      id='roster'
      title='청솔푸드'
      fullTitle='이 공고 명단'
      tone='blue'
      onIntent={RosterFull.preload}
      full={<RosterFull />}
    >
      <TileNumber size='hero' unit='등'>
        2
      </TileNumber>
      <TileCaption>가야유통보다 0.020%p 높았어요</TileCaption>
      <TileFigure>
        <NearLens compact />
        <BidStrip />
      </TileFigure>
    </BoardTile>
  );
}
