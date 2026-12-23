/** @module 책임: `오늘 전국 개찰` 칸의 기본 모습(건수, 많은 시도 다섯, 진하기 그림)을 그린다. */
import { groupDigits } from '@/shared/lib/number-format';
import { TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { REGION_TOTAL, TOP_REGIONS } from '../utils/regions';
import { MapFrame } from './map-frame';
import { RegionPicture } from './region-grid';

export function MapTile() {
  return (
    <MapFrame
      id='map'
      title='오늘 전국 개찰'
      fullTitle={`오늘 전국 개찰 ${groupDigits(REGION_TOTAL)}건`}
      tone='sky'
    >
      <TileNumber unit='건'>{groupDigits(REGION_TOTAL)}</TileNumber>
      <TileFigure>
        <div className='flex min-h-0 flex-1 items-end gap-6'>
          <ul className='hidden w-2/5 shrink-0 text-label font-semibold tabular-nums [@container_figure_(min-width:18rem)_and_(min-height:8.5rem)]:block'>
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
    </MapFrame>
  );
}
