/**
 * @module 책임: 펼친 전국 개찰 칸을 두 날로 나눠 잇는다. 오늘은 왼쪽 지도에서 고른 시도로 오른쪽 결과를 거르고(고른 시도는 펼쳐 있는 동안만 산다), 다음 개찰일은
 * 아직 거를 결과가 없어 지도와 지역별 공고 수를 나란히 보이기만 한다.
 */
'use client';

import { useState, type ReactNode } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { TileFull, TileSide } from '@/shared/ui/expand-board/tile-full';

import { mapHint, type OpeningDay } from '../utils/present-openings';
import { ResultsSheet } from './results-sheet';
import { SidoCountsSheet } from './sido-counts-sheet';
import { SidoLabels } from './sido-labels';
import { SidoPicker } from './sido-picker';
import { SidoPicture } from './sido-picture';
import { TopSidoPicker } from './top-sido-picker';
import { TopSidos } from './top-sidos';

export default function OpeningsFull({ openingDay }: { readonly openingDay: OpeningDay }) {
  return openingDay.today ? (
    <TodayFull openingDay={openingDay} />
  ) : (
    <ComingFull openingDay={openingDay} />
  );
}

function TodayFull({
  openingDay: { sidos, unknownRegionCount }
}: {
  readonly openingDay: OpeningDay;
}) {
  const [pickedId, setPickedId] = useState<string | null>(null);
  // 펼친 채로 하루가 바뀌면 고른 시도에 개찰이 없을 수 있다. 그때는 전국으로 돌아간다.
  const picked = sidos.find(({ id }) => id === pickedId) ?? null;
  const pick = (id: string) => setPickedId(id === picked?.id ? null : id);
  return (
    <TileFull>
      <MapSide hint={mapHint(picked?.name ?? null)} unknownRegionCount={unknownRegionCount}>
        <div data-slot='openings-top'>
          <TopSidoPicker sidos={sidos} picked={picked?.id ?? null} onPick={pick} />
        </div>
        <SidoPicker sidos={sidos} picked={picked?.id ?? null} onPick={pick} />
      </MapSide>
      <ResultsSheet sidos={sidos} picked={picked} onPick={setPickedId} />
    </TileFull>
  );
}

function ComingFull({ openingDay }: { readonly openingDay: OpeningDay }) {
  const { sidos, unknownRegionCount } = openingDay;
  return (
    <TileFull>
      <MapSide hint='지역별 개찰 예정 공고 수예요' unknownRegionCount={unknownRegionCount}>
        <TopSidos sidos={sidos} />
        <div data-slot='openings-map-frame'>
          <SidoPicture sidos={sidos} />
          <SidoLabels sidos={sidos} />
        </div>
      </MapSide>
      <SidoCountsSheet openingDay={openingDay} />
    </TileFull>
  );
}

/** 지도 자리다. `children`은 많은 시도 목록과 지도이고, 무엇을 기준으로 셌는지는 지도가 비는 자리에 선다. */
function MapSide({
  hint,
  unknownRegionCount,
  children
}: {
  readonly hint: string;
  readonly unknownRegionCount: number;
  readonly children: ReactNode;
}) {
  return (
    <TileSide description={hint}>
      <div data-slot='openings-map'>
        <div data-slot='openings-map-row'>{children}</div>
        <div data-slot='openings-map-basis' className='text-label text-tile-sub'>
          <p>학교가 있는 지역 기준이에요</p>
          {unknownRegionCount === 0 ? null : (
            <p>지역이 표시되지 않은 공고는 {formatCount(unknownRegionCount)}이에요</p>
          )}
        </div>
      </div>
    </TileSide>
  );
}
