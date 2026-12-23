/** @module 책임: `놓쳤지만 eatbid면 낙찰` 칸의 기본 모습(건수, 금액, 달마다 막대)을 그린다. */
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { MISSED_TOTAL } from '../utils/missed-notices';
import { MonthBars } from './month-bars';
import { WhatFrame } from './what-frame';

export function WhatTile() {
  return (
    <WhatFrame id='what' title='놓쳤지만 eatbid면 낙찰' tone='teal'>
      <TileNumber unit='건'>{MISSED_TOTAL}</TileNumber>
      <TileCaption>
        낙찰받지 못한 공고 995건 중
        <span className='hidden lg:block'>낙찰 금액 합계 1억 8,319만원</span>
      </TileCaption>
      <TileFigure>
        <MonthBars />
      </TileFigure>
    </WhatFrame>
  );
}
