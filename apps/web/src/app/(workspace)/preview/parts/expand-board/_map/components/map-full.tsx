/** @module 책임: `오늘 전국 개찰`의 펼친 모습 — 지역 고르기와 방금 나온 결과 목록 — 을 그리고, 고른 지역을 소유한다. */
'use client';

import { useState } from 'react';

import { formatValuePercent } from '@/shared/lib/number-format';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';

import { SheetRow } from '@/app/(workspace)/preview/parts/expand-board/_components/sheet-row';
import { openedNotices } from '../utils/regions';
import { RegionPicker } from './region-grid';

export default function MapFull() {
  const [region, setRegion] = useState<string | null>(null);
  return (
    <TileFull>
      <TileSide>
        <RegionPicker picked={region} onPick={setRegion} />
      </TileSide>
      <TileSheet title={region === null ? '방금 나온 결과' : `${region} 개찰 결과`}>
        <ul>
          {openedNotices(region).map((notice) => (
            <SheetRow
              key={notice.key}
              name={notice.school}
              value={formatValuePercent(notice.awarded)}
              detail={
                <>
                  <span>{notice.time}</span>
                  <span>참여 {notice.firms}곳</span>
                  <span>{notice.winner} 낙찰</span>
                </>
              }
            />
          ))}
        </ul>
      </TileSheet>
    </TileFull>
  );
}
