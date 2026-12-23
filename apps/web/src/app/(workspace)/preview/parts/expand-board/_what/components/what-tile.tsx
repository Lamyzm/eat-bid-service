/** @module 책임: `놓쳤지만 eatbid면 낙찰` 칸의 기본 모습(건수, 금액, 달마다 막대)을 그리고 펼친 모습을 누를 때 받게 한다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { MISSED_TOTAL } from '../utils/missed-notices';
import { MonthBars } from './month-bars';

const WhatFull = lazyFull(() => import('./what-full'));

export function WhatTile() {
  return (
    <BoardTile
      id='what'
      title='놓쳤지만 eatbid면 낙찰'
      tone='teal'
      onIntent={WhatFull.preload}
      full={<WhatFull />}
    >
      <TileNumber unit='건'>{MISSED_TOTAL}</TileNumber>
      <TileCaption>
        낙찰받지 못한 공고 995건 중<span className='hidden lg:block'>낙찰 금액 1억 8,319만원</span>
      </TileCaption>
      <TileFigure>
        <MonthBars />
      </TileFigure>
    </BoardTile>
  );
}
