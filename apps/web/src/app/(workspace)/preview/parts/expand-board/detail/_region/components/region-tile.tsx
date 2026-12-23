/** @module 책임: `경남 육류 낙찰률` 칸의 기본 모습(가운데 값과 분포)을 그리고 펼친 모습을 누를 때 받게 한다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { AwardHistogram } from './award-histogram';

const RegionFull = lazyFull(() => import('./region-full'));

export function RegionTile() {
  return (
    <BoardTile
      id='region'
      title='경남 육류 낙찰률'
      tone='sky'
      onIntent={RegionFull.preload}
      full={<RegionFull />}
    >
      <TileNumber size='fact' unit='%'>
        89.999
      </TileNumber>
      <TileCaption>지난 1년 3,321건의 가운데 값</TileCaption>
      <TileFigure>
        <AwardHistogram />
      </TileFigure>
    </BoardTile>
  );
}
