/** @module 책임: `이번 달 낙찰` 칸의 기본 모습(건수, 개찰 건수, 네모 그림)을 그리고 펼친 모습을 누를 때 받게 한다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { MONTH_TOTAL } from '../utils/results-sample';
import { ResultLegend, ResultWaffle } from './result-waffle';

const ResultsFull = lazyFull(() => import('./results-full'));

export function ResultsTile() {
  const { won, above, below } = MONTH_TOTAL;
  return (
    <BoardTile
      id='results'
      title='이번 달 낙찰'
      fullTitle='날짜별 내 결과'
      tone='grey'
      onIntent={ResultsFull.preload}
      full={<ResultsFull />}
    >
      <TileNumber unit='건'>{won}</TileNumber>
      <TileCaption>개찰 {won + above + below}건 중</TileCaption>
      <TileFigure>
        <ResultWaffle />
        <ResultLegend />
      </TileFigure>
    </BoardTile>
  );
}
