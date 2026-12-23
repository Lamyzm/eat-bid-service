/** @module 책임: `놓쳤지만 eatbid면 낙찰`의 펼친 모습 — 건수와 달마다 막대, 공고마다 견준 값 — 을 그린다. */
import { formatBidValuePercent, formatValuePercent } from '@/shared/lib/number-format';
import { TileNumber } from '@/shared/ui/expand-board/tile-face';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';

import { SheetRow } from '@/app/(workspace)/preview/parts/expand-board/_components/sheet-row';
import { MISSED_NOTICES, MISSED_TOTAL } from '../utils/missed-notices';
import { MonthBars } from './month-bars';

export default function WhatFull() {
  return (
    <TileFull>
      <TileSide>
        <TileNumber unit='건'>{MISSED_TOTAL}</TileNumber>
        <p className='text-control text-tile-sub'>
          낙찰받지 못한 공고 995건 중, 낙찰 금액 합계 1억 8,319만원
        </p>
        <div className='flex min-h-0 flex-1 flex-col justify-end'>
          <MonthBars />
        </div>
      </TileSide>
      <TileSheet title='eatbid 값이었다면 낙찰인 공고'>
        <ul>
          {MISSED_NOTICES.map((notice) => (
            <SheetRow
              key={notice.key}
              name={notice.school}
              value={`eatbid ${formatBidValuePercent(notice.eatbid)}`}
              detail={
                <>
                  <span>{notice.date}</span>
                  <span>낙찰 값 {formatValuePercent(notice.awarded)}</span>
                  <span>내 값 {formatValuePercent(notice.mine)}</span>
                </>
              }
            />
          ))}
        </ul>
      </TileSheet>
    </TileFull>
  );
}
