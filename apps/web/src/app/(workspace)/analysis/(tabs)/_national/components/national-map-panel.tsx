/**
 * @module 책임: 전국 탭 지도 판(제목·시도 지도·범례)을 그린다. 지도에서 시도를 누르면 시도 표와 같은 고름을 바꾼다.
 */
'use client';

import { SidoLegend } from '@/app/(workspace)/analysis/(tabs)/_components/sido-legend';
import { SidoMap } from '@/app/(workspace)/analysis/(tabs)/_components/sido-map';
import type { NationalView } from '../utils/present-national';

export function NationalMapPanel({
  view,
  selected,
  onSelect
}: {
  readonly view: NationalView;
  readonly selected: string | null;
  readonly onSelect: (id: string) => void;
}) {
  return (
    <section
      aria-labelledby='national-map-title'
      className='national-map rounded-panel bg-panel px-5 py-4 shadow-panel'
    >
      {/* 판은 옆 표 높이까지 늘고(판 높이 맞춤) 지도는 그 안에서 위에 붙어 내려온다. */}
      <div className='national-map-inner flex flex-col gap-2'>
        <h2 id='national-map-title' className='text-label font-bold text-ink-1'>
          시도별 낙찰 공고
        </h2>
        <SidoMap
          shapes={view.shapes}
          selected={selected}
          onSelect={onSelect}
          label='시도별 낙찰 공고 지도. 시도를 고르면 시군구 표가 그 시도로 바뀌어요.'
        />
        <SidoLegend steps={view.legend} label='색깔별 낙찰 공고 수' />
      </div>
    </section>
  );
}
