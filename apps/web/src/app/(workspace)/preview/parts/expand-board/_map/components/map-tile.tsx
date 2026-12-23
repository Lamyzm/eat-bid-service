/** @module 책임: `오늘 전국 개찰` 칸의 기본 모습(건수, 많은 시도 다섯, 진하기 그림)을 그리고 펼친 모습을 누를 때 받게 한다. */
'use client';

import { groupDigits } from '@/shared/lib/number-format';
import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { REGION_TOTAL, TOP_REGIONS } from '../utils/regions';
import { RegionPicture } from './region-grid';

const MapFull = lazyFull(() => import('./map-full'));

export function MapTile() {
  return (
    <BoardTile
      id='map'
      title='오늘 전국 개찰'
      fullTitle={`오늘 전국 개찰 ${groupDigits(REGION_TOTAL)}건`}
      tone='sky'
      onIntent={MapFull.preload}
      full={<MapFull />}
    >
      <TileNumber unit='건'>{groupDigits(REGION_TOTAL)}</TileNumber>
      <TileFigure>
        <div className='flex min-h-0 flex-1 items-end gap-6'>
          <ul className='hidden w-2/5 shrink-0 text-label font-semibold tabular-nums @min-[18rem]/figure:block'>
            {TOP_REGIONS.map((region) => (
              <li
                key={region.name}
                className='flex justify-between border-b border-tile-line py-[min(0.25rem,1.6cqh)] last:border-0'
              >
                <span>{region.name}</span>
                <span className='font-extrabold'>{region.count}</span>
              </li>
            ))}
          </ul>
          <RegionPicture />
        </div>
      </TileFigure>
    </BoardTile>
  );
}
