/**
 * @module 책임: 지역 낙찰 점 그림의 크게 보기 판 — 전국 낙찰 옅은 점(판 안 기본 켬), 개찰 시각 가로 확대(끌기·휠·키·띠 단추와 −/+/전체 보기),
 * 확대한 기간에서 다시 정한 세로 위 끝·위 끝 밖 건수 — 를 잇는다. 무거운 도구는 화면 안 그림에 두지 않고 여기만 둔다(#998).
 */
'use client';

import { useQueryState } from 'nuqs';
import { useState } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { ChartExpand, EXPAND_PLOT_MIN_PX } from '@/shared/ui/plot/chart-expand';
import type { PlotLegendRow } from '@/shared/ui/plot/plot-legend-layout';
import { useZoomDomain, type XDomain, ZoomLayer } from '@/shared/ui/plot/zoom-layer';

import type { AnalysisPeriod } from '@/shared/lib/analysis-search';
import { AREA_EXPAND_KEEP } from '@/app/(workspace)/analysis/areas/[eligibilityAreaId]/_utils/area-search';
import { useNationalHaze } from '../hooks/use-national-haze';
import { overTopCount, topPp } from '../utils/award-dots';
import { AwardPlot, type AwardPlotProps } from './award-plot';

/** 그림 칸 안쪽 여백(px)이다 — 가로 눈금은 왼쪽 6부터 오른쪽 세로 눈금 칸(68)+6 앞까지다(`award-dots.ts` PAD). */
const INSET = { left: 6, right: 74 } as const;
/** 가장 좁게 볼 기간(2주)이다. 그보다 좁히면 공고 한두 건만 남아 읽을 흐름이 없다. */
const MIN_SPAN_MS = 14 * 86_400_000;

export function AwardExpand({
  title,
  period,
  plot,
  nationalLegend
}: {
  readonly title: string;
  readonly period: AnalysisPeriod;
  readonly plot: Omit<AwardPlotProps, 'fill' | 'haze'>;
  /** 화면 안 범례 줄을 받아 전국 낙찰 줄만 판 몫(기본 켬)으로 바꾼다. */
  readonly nationalLegend: (
    state: ReturnType<typeof useNationalHaze>,
    toggle: PlotLegendRow['toggle']
  ) => PlotLegendRow;
}) {
  const full: XDomain = [plot.from, plot.to];
  const zoom = useZoomDomain(full, MIN_SPAN_MS);
  const [start, end] = zoom.domain;
  // 판 부품은 닫혀 있어도 띠 끝에 서 있다. 전국 점은 판이 열렸을 때(주소 `big=1`)만 읽는다.
  const [big] = useQueryState('big');
  const [hazeOn, setHazeOn] = useState(true);
  const haze = useNationalHaze(period, big === '1' && hazeOn);
  const inside = plot.awards.filter((award) => award.at >= start && award.at <= end);
  // 확대하면 세로 위 끝을 보이는 기간 안 점에서 다시 정한다 — 범위 밖 공고가 축을 끌어 점이 아래로 몰리지 않게.
  const top = zoom.zoomed
    ? topPp([
        ...inside.map((award) => award.gapPp),
        ...plot.mine.filter((bid) => bid.at >= start && bid.at <= end).map((bid) => bid.gapPp)
      ])
    : plot.top;
  const legend = [
    ...plot.legend.filter((row) => row.id !== 'national'),
    nationalLegend(haze, { pressed: hazeOn, onPressedChange: setHazeOn })
  ];
  return (
    <ChartExpand
      title={title}
      zoom={zoom}
      rangeText={`보이는 낙찰 공고 ${formatCount(inside.length)}`}
      keep={AREA_EXPAND_KEEP}
      band={null}
    >
      <ZoomLayer zoom={zoom} inset={INSET}>
        <AwardPlot
          {...plot}
          from={start}
          to={end}
          top={top}
          legend={legend}
          overCount={overTopCount(plot.awards, { from: start, to: end, top })}
          fill={{ minHeight: EXPAND_PLOT_MIN_PX }}
          haze={haze.kind === 'ready' && hazeOn ? haze.points : null}
        />
      </ZoomLayer>
    </ChartExpand>
  );
}
