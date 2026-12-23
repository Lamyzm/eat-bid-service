/** @module 책임: `이 학교 지난 낙찰` 칸의 기본 모습(최근 낙찰 값과 열두 번의 선)을 그린다. */
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { PastChart, PastLegend } from './past-chart';
import { PastFrame } from './past-frame';

export function PastTile() {
  return (
    <PastFrame id='past' title='이 학교 지난 낙찰' tone='grey' wideSheet>
      <TileNumber size='fact'>88.619%</TileNumber>
      <TileCaption>11월 20일 샘터유통 낙찰, 하한보다 0.595%p 높은 값</TileCaption>
      <PastLegend place='head' />
      <TileFigure>
        <PastChart />
      </TileFigure>
    </PastFrame>
  );
}
