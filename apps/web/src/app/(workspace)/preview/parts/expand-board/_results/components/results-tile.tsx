/** @module 책임: `이번 달 낙찰` 칸의 기본 모습(건수, 개찰 건수, 네모 그림)을 그린다. */
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { MONTH_TOTAL } from '../utils/results-sample';
import { ResultLegend, ResultWaffle } from './result-waffle';
import { ResultsFrame } from './results-frame';

export function ResultsTile() {
  const { won, above, below } = MONTH_TOTAL;
  return (
    <ResultsFrame id='results' title='이번 달 낙찰' fullTitle='날짜별 내 결과' tone='grey'>
      <TileNumber unit='건'>{won}</TileNumber>
      <TileCaption>개찰 {won + above + below}건 중</TileCaption>
      <TileFigure>
        <ResultWaffle />
        <ResultLegend />
      </TileFigure>
    </ResultsFrame>
  );
}
