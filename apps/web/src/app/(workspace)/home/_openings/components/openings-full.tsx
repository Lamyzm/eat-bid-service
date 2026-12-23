/** @module 책임: 펼친 전국 개찰 칸 — 왼쪽 누르는 지도, 오른쪽 방금 나온 결과나 지역별 공고 수 — 을 잇고 고른 시도를 든다. 고른 시도는 펼쳐 있는 동안만 산다. */
'use client';

import { useState } from 'react';

import { withJosa } from '@/shared/lib/josa';
import { formatCount } from '@/shared/lib/number-format';
import { TileFull, TileSide } from '@/shared/ui/expand-board/tile-full';

import type { OpeningDay } from '../utils/present-openings';
import { ResultsSheet } from './results-sheet';
import { SidoCountsSheet } from './sido-counts-sheet';
import { SidoPicker } from './sido-picker';
import { TopSidos } from './top-sidos';

function hintOf({ today }: OpeningDay, picked: string | null): string {
  if (!today) return '지역별 개찰 예정 공고 수예요';
  return picked === null
    ? '지역을 누르면 그 지역 결과만 나와요'
    : `${withJosa(picked, '을/를')} 다시 누르면 전국 결과가 나와요`;
}

export default function OpeningsFull({ openingDay }: { readonly openingDay: OpeningDay }) {
  const [pickedId, setPickedId] = useState<string | null>(null);
  const { today, sidos, unknownRegionCount } = openingDay;
  // 펼친 채로 하루가 바뀌면 고른 시도에 개찰이 없을 수 있다. 그때는 전국으로 돌아간다.
  const picked = sidos.find(({ id }) => id === pickedId) ?? null;
  return (
    <TileFull>
      <TileSide description={hintOf(openingDay, picked?.name ?? null)}>
        <div data-slot='openings-map'>
          <div data-slot='openings-map-row'>
            <TopSidos sidos={sidos} />
            <SidoPicker
              sidos={sidos}
              picked={picked?.id ?? null}
              onPick={(id) => setPickedId(id === picked?.id ? null : id)}
            />
          </div>
          <div data-slot='openings-map-basis' className='text-label text-tile-sub'>
            <p>학교가 있는 지역 기준이에요</p>
            {unknownRegionCount === 0 ? null : (
              <p>지역이 표시되지 않은 공고는 {formatCount(unknownRegionCount)}이에요</p>
            )}
          </div>
        </div>
      </TileSide>
      {today ? (
        <ResultsSheet sidos={sidos} picked={picked} onPick={setPickedId} />
      ) : (
        <SidoCountsSheet openingDay={openingDay} picked={picked?.id ?? null} />
      )}
    </TileFull>
  );
}
