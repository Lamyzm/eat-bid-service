/** @module 책임: `이 학교 지난 낙찰`의 펼친 모습 — 좁은 설명과 넓은 자료 판(큰 그림과 표) — 을 그린다. */
import { formatValuePercent } from '@/shared/lib/number-format';
import { TileNumber } from '@/shared/ui/expand-board/tile-face';
import { TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';

import { SheetRow } from '@/app/(workspace)/preview/parts/expand-board/_components/sheet-row';
import { PAST_AWARDS } from '../utils/past-awards';
import { PastChart, PastLegend } from './past-chart';

export default function PastFull() {
  return (
    <>
      <TileSide narrow>
        <TileNumber size='fact' unit='%'>
          88.619
        </TileNumber>
        <p className='text-control text-tile-sub'>11월 20일 가야유통 낙찰</p>
      </TileSide>
      <TileSheet title='육류 공고 12건' description={<PastLegend />}>
        <div className='@container/figure flex h-64 flex-col px-2.5 [--tile-ground:var(--eb-panel)]'>
          <PastChart />
        </div>
        <ul className='mt-4'>
          {PAST_AWARDS.toReversed().map(({ month, awarded, mine, eatbid }, index) => (
            <SheetRow
              key={index}
              name={`${month}월 공고`}
              value={formatValuePercent(awarded)}
              detail={
                <>
                  <span>내 값 {formatValuePercent(mine)}</span>
                  <span>eatbid 추천 {formatValuePercent(eatbid)}</span>
                </>
              }
            />
          ))}
        </ul>
      </TileSheet>
    </>
  );
}
