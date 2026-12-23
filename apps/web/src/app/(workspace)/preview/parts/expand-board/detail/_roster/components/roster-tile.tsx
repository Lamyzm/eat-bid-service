/** @module 책임: 이 공고에서 내 순위 칸의 기본 모습(등수, 낙찰과 차이, 돋보기)을 그린다. */
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { BidStrip } from './bid-strip';
import { NearLens } from './near-lens';
import { RosterFrame } from './roster-frame';

export function RosterTile() {
  return (
    <RosterFrame id='roster' title='청솔푸드' fullTitle='이 공고 명단' tone='blue'>
      <TileNumber size='hero' unit='등'>
        2
      </TileNumber>
      <TileCaption>1등 가야유통보다 0.020%p 높았어요</TileCaption>
      <TileFigure>
        <NearLens />
        <BidStrip />
      </TileFigure>
    </RosterFrame>
  );
}
