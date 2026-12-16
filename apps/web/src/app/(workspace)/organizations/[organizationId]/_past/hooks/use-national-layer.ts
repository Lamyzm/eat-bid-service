/**
 * @module 책임: 지난 공고 그림 하나(화면 안 또는 크게 보기 판)의 전국 낙찰 층을 잇는다 — 주소의 켜고 끄기·거름, 시도를 펼칠 지역 목록, 옅은 점
 * 읽기, 그리고 범례의 `전국 낙찰` 켜고 끄기 줄.
 */
'use client';

import type { AwardPointPeriod } from '@eatbid/contracts/api/v1/analysis';

import { formatCount } from '@/shared/lib/number-format';
import type { PlotLegendRow } from '@/shared/ui/plot/plot-legend-layout';

import { useNationalAreas, useNationalHaze } from './use-national-haze';
import { useNationalFilter } from './use-national-filter';

/**
 * `big`은 크게 보기 판의 층인지(기본 켬)다. `active`가 거짓이면 아무것도 읽지 않는다 — 판 부품은 닫혀 있어도 화면 띠에 서 있으므로, 판이
 * 열렸을 때만 읽게 부르는 쪽이 넘긴다.
 */
export function useNationalLayer(period: AwardPointPeriod, big: boolean, active = true) {
  const filter = useNationalFilter(big);
  // 판은 거름 목록을 늘 보이므로 읽고, 화면 안 그림은 주소에 시도 거름이 남았을 때만 그 시도를 펼치려 읽는다.
  const areas = useNationalAreas(
    period,
    active && (big || (filter.on && filter.region.kind === 'sido'))
  );
  const state = useNationalHaze({
    period,
    on: active && filter.on,
    items: filter.items,
    region: filter.region,
    areas,
    monthly: big && filter.items.length > 0
  });
  const legend: PlotLegendRow = {
    id: 'national',
    swatch: 'haze',
    name: '전국 낙찰',
    // 범례 값은 지금 거름의 전체 건수다. 고르게 뽑아 그렸는지는 거름 판 아래 줄이 말한다. 끄거나 처음 읽는 중이면 값을 비우고, 못 읽었으면
    // 모르는 값(`–`)이다 — 실패 문장은 거름 판 아래 줄이 말한다.
    value:
      state.kind === 'ready'
        ? formatCount(state.data.sampleCount)
        : state.kind === 'failed'
          ? '–'
          : '',
    toggle: { pressed: filter.on, onPressedChange: filter.setOn }
  };
  return { filter, areas, state, legend };
}
