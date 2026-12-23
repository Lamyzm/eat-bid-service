/** @module 책임: `이 학교 지난 낙찰` 칸의 기본 모습(최근 낙찰 값과 열두 번의 선)을 그리고 펼친 모습을 누를 때 받게 한다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { PastChart, PastLegend } from './past-chart';

const PastFull = lazyFull(() => import('./past-full'));

export function PastTile() {
  return (
    <BoardTile
      id='past'
      title='이 학교 지난 낙찰'
      tone='grey'
      onIntent={PastFull.preload}
      full={<PastFull />}
    >
      <TileNumber size='fact' unit='%'>
        88.619
      </TileNumber>
      <TileCaption>11월 20일 가야유통 낙찰, 하한보다 0.595%p 높은 값</TileCaption>
      <PastLegend place='head' />
      <TileFigure>
        <PastChart />
      </TileFigure>
    </BoardTile>
  );
}
