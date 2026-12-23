/** @module 책임: `다음 개찰까지` 칸 — 다이얼이 숫자를 품은 기본 모습 — 을 그린다. */
import { TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { ClockFrame } from './clock-frame';
import { OpeningDial } from './opening-dial';

export function ClockTile() {
  return (
    <ClockFrame id='clock' title='다음 개찰까지' fullTitle='오늘 내 공고 34건' tone='blue'>
      <TileNumber asideOnly>18분</TileNumber>
      <TileFigure>
        <OpeningDial />
      </TileFigure>
    </ClockFrame>
  );
}
