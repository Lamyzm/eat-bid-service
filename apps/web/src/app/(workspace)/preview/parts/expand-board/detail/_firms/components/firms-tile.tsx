/** @module 책임: `이 학교 최다 낙찰` 칸의 기본 모습(업체 이름과 다음 업체 막대)을 그리고 펼친 모습을 누를 때 받게 한다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { TileCaption, TileFigure, TileList, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { BarRow } from '@/app/(workspace)/preview/parts/expand-board/_components/bar-row';
import { OTHER_FIRMS, TOP_FIRM } from '../utils/school-winners';

const FirmsFull = lazyFull(() => import('./firms-full'));

export function FirmsTile() {
  return (
    <BoardTile
      id='firms'
      title='이 학교 최다 낙찰'
      tone='amber'
      onIntent={FirmsFull.preload}
      full={<FirmsFull />}
    >
      <TileNumber size='name'>{TOP_FIRM.name}</TileNumber>
      <TileCaption>육류 17건에서 {TOP_FIRM.wins}번</TileCaption>
      <TileFigure>
        <TileList>
          {OTHER_FIRMS.map(({ name, wins }) => (
            <BarRow key={name} label={name} value={`${wins}번`} ratio={wins / TOP_FIRM.wins} />
          ))}
        </TileList>
      </TileFigure>
    </BoardTile>
  );
}
