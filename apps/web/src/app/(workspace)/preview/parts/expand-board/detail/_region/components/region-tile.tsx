/** @module 책임: `경남 육류 낙찰률` 칸의 기본 모습(가운데 값과 분포)을 그린다. */
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { AwardHistogram } from './award-histogram';
import { RegionFrame } from './region-frame';

export function RegionTile() {
  return (
    <RegionFrame id='region' title='경남 육류 낙찰률' tone='sky'>
      <TileNumber size='fact'>89.999%</TileNumber>
      <TileCaption>지난 1년 3,321건의 중앙값</TileCaption>
      <TileFigure>
        <AwardHistogram />
      </TileFigure>
    </RegionFrame>
  );
}
