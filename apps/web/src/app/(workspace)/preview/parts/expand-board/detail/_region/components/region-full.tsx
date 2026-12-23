/** @module 책임: `경남 육류 낙찰률`의 펼친 모습 — 큰 분포와 구간마다 공고 수 — 을 그린다. */
import { formatCount, formatPercent } from '@/shared/lib/number-format';
import { TileNumber } from '@/shared/ui/expand-board/tile-face';
import { TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';

import { SheetRow } from '@/app/(workspace)/preview/parts/expand-board/_components/sheet-row';
import { AWARD_BINS, THIS_AWARD_BIN } from '../utils/award-bins';
import { AwardHistogram } from './award-histogram';

export default function RegionFull() {
  return (
    <>
      <TileSide>
        <TileNumber size='fact' unit='%'>
          89.999
        </TileNumber>
        <p className='text-control text-tile-sub'>지난 1년 3,321건의 가운데 값</p>
        <AwardHistogram />
      </TileSide>
      <TileSheet title='낙찰률 구간'>
        <ul>
          {AWARD_BINS.map(({ from, count }, index) => (
            <SheetRow
              key={from}
              name={`${formatPercent(from)}부터`}
              value={formatCount(count)}
              detail={index === THIS_AWARD_BIN ? <span>이 공고 낙찰</span> : null}
            />
          ))}
        </ul>
      </TileSheet>
    </>
  );
}
