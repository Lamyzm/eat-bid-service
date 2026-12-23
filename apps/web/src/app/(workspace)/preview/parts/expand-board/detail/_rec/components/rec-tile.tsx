/** @module 책임: `eatbid 값이었다면 낙찰` 칸의 기본 모습(건수와 값 방식 비교)을 그린다. */
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { RecFrame } from './rec-frame';
import { WinBoxes } from './win-boxes';

export function RecTile() {
  return (
    <RecFrame id='rec' title='eatbid 값이었다면 낙찰' tone='teal'>
      <TileNumber size='fact' unit='건'>
        1
      </TileNumber>
      <TileCaption>이 학교 육류 12건 중</TileCaption>
      <TileFigure>
        <WinBoxes />
      </TileFigure>
    </RecFrame>
  );
}
