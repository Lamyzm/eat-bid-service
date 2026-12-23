/** @module 책임: `이 학교 최다 낙찰`의 펼친 모습 — 1위 업체와 업체마다 낙찰 번수 막대 — 을 그린다. */
import { TileNumber } from '@/shared/ui/expand-board/tile-face';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';

import { BarRow } from '@/app/(workspace)/preview/parts/expand-board/_components/bar-row';
import { OTHER_FIRMS, TOP_FIRM } from '../utils/school-winners';

export default function FirmsFull() {
  return (
    <TileFull>
      <TileSide>
        <TileNumber size='name'>{TOP_FIRM.name}</TileNumber>
        <p className='text-control text-tile-sub'>육류 17건 중 {TOP_FIRM.wins}건</p>
      </TileSide>
      <TileSheet title='낙찰받은 업체'>
        <ul data-tile-tone='amber' className='px-2.5'>
          {[TOP_FIRM, ...OTHER_FIRMS].map(({ name, wins }) => (
            <BarRow
              key={name}
              label={name}
              value={`${wins}건`}
              ratio={wins / TOP_FIRM.wins}
              className='h-11'
            />
          ))}
        </ul>
      </TileSheet>
    </TileFull>
  );
}
