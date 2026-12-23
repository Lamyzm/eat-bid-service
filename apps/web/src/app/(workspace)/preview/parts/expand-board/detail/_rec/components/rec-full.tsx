/** @module 책임: `eatbid 값이었다면 낙찰`의 펼친 모습 — 건수 비교와 값 방식 설명 — 을 그린다. */
import { formatCount } from '@/shared/lib/number-format';
import { TileNumber } from '@/shared/ui/expand-board/tile-face';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';

import { SheetRow } from '@/app/(workspace)/preview/parts/expand-board/_components/sheet-row';
import { MODEL_WINS } from '../utils/model-wins';
import { WinBoxes } from './win-boxes';

export default function RecFull() {
  return (
    <TileFull>
      <TileSide>
        <TileNumber size='fact' unit='건'>
          1
        </TileNumber>
        <p className='text-control text-tile-sub'>이 학교 육류 12건 중</p>
        <WinBoxes />
      </TileSide>
      <TileSheet title='값 방식별 낙찰 건수'>
        <ul>
          {MODEL_WINS.map(({ key, name, wins }) => (
            <SheetRow key={key} name={name} value={formatCount(wins)} detail={null} />
          ))}
        </ul>
      </TileSheet>
    </TileFull>
  );
}
