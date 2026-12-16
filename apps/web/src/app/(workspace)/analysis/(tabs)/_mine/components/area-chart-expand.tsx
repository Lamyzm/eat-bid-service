/**
 * @module 책임: 심화 분석 '내 지역' 그림의 크게 보기 판 — 띠의 보기 분절(분포 막대·누적 곡선, 화면 안 띠와 같은 주소 `chart`)과 기간 분절
 * (지난 12달·6달, 화면의 기간과 같은 주소 `period`), 가로 확대(끌기·휠·키·띠 단추) — 을 잇는다. 무거운 도구는 화면 안 그림에 두지 않고
 * 여기만 둔다(#998). 기간을 바꾸면 서버가 다시 세어 범례 건수가 바뀐다(screen-system §9.5 예외).
 */
'use client';

import { useQueryState, useQueryStates } from 'nuqs';
import { useTransition } from 'react';

import { AreaCumulative } from '@/entities/area-distribution/components/area-cumulative';
import { AreaDistribution } from '@/entities/area-distribution/components/area-distribution';
import type { MarksToggle } from '@/entities/area-distribution/utils/distribution-legend';
import type { DistributionView } from '@/entities/area-distribution/utils/distribution-view';
import {
  ANALYSIS_PERIOD_LABEL,
  ANALYSIS_PERIODS,
  analysisSearchParsers
} from '@/shared/lib/analysis-search';
import { ChartExpand, EXPAND_PLOT_MIN_PX } from '@/shared/ui/plot/chart-expand';
import { PlotSegmented } from '@/shared/ui/plot/plot-segmented';
import { useZoomDomain, type XDomain, ZoomLayer } from '@/shared/ui/plot/zoom-layer';

import { AREA_CHART_EXPAND_KEEP } from '../utils/chart-expand-keep';
import {
  AREA_CHART_VIEW_OPTIONS,
  type AreaChartView,
  areaChartViewParser
} from '../utils/chart-view-search';

/** 그림 칸 안쪽 여백(px)이다 — 분포 막대(ECharts 격자 좌우 4)와 누적 곡선(왼쪽 4·오른쪽 눈금 44)이 다르다. */
const INSET: Record<AreaChartView, { readonly left: number; readonly right: number }> = {
  bars: { left: 4, right: 4 },
  curve: { left: 4, right: 44 }
};

/** 가장 좁게 볼 가로 폭(%p)이다. 서버 구간 하나(0.05%p)보다 좁으면 막대 하나가 판을 덮는다. */
const MIN_SPAN = 0.05;

const PERIODS = ANALYSIS_PERIODS.map((value) => ({
  value,
  label: ANALYSIS_PERIOD_LABEL[value]
}));

const signed = (value: number) => `${value >= 0 ? '+' : '−'}${Math.abs(value).toFixed(2)}`;
// 소리 내 읽어도 무엇과 견준 범위인지 들리게 기준(하한선보다)을 앞에 둔다.
const rangeText = ([from, to]: XDomain) => `하한선보다 ${signed(from)} ~ ${signed(to)}%p`;

export function AreaChartExpand({
  title,
  view,
  marks
}: {
  /** 지역 이름 `경남 김해시 제한`이다. 판 머리에 쓴다. */
  readonly title: string;
  /** 화면 안 그림과 같은 모델이다(내 점 켜고 끄기 포함). */
  readonly view: DistributionView;
  readonly marks: MarksToggle | null;
}) {
  const [chart, setChart] = useQueryState(
    'chart',
    areaChartViewParser.withOptions({ shallow: true, history: 'replace' })
  );
  const [pending, startTransition] = useTransition();
  // 기간은 서버가 다시 세는 조건이라 화면을 다시 읽는다(shallow 끔). 판은 주소 `big`이 남아 열린 채로 새 숫자를 받는다.
  const [{ period }, setSearch] = useQueryStates(
    { period: analysisSearchParsers.period },
    { shallow: false, history: 'replace', startTransition }
  );
  const full: XDomain = [Number(view.axis.minPp), Number(view.axis.maxPp)];
  const zoom = useZoomDomain(full, MIN_SPAN);
  const shownDomain = zoom.zoomed ? zoom.domain : undefined;
  return (
    <ChartExpand
      title={`${title} 공고의 낙찰 값`}
      zoom={zoom}
      rangeText={rangeText(zoom.domain)}
      keep={AREA_CHART_EXPAND_KEEP}
      band={[
        <PlotSegmented
          key='view'
          label='그림 보기'
          value={chart}
          options={AREA_CHART_VIEW_OPTIONS}
          onValueChange={(next) => void setChart(next)}
        />,
        <div key='period' aria-busy={pending}>
          <PlotSegmented
            label='기간'
            value={period}
            options={PERIODS}
            onValueChange={(next) => void setSearch({ period: next })}
          />
        </div>
      ]}
    >
      <ZoomLayer
        zoom={zoom}
        inset={INSET[chart]}
        formatRange={([from, to]) => `${signed(from)} ~ ${signed(to)}%p`}
      >
        {chart === 'curve' ? (
          <AreaCumulative
            view={view}
            marks={marks}
            fill
            height={EXPAND_PLOT_MIN_PX}
            domain={shownDomain}
          />
        ) : (
          <AreaDistribution
            view={view}
            label='낙찰 값 분포'
            marks={marks}
            fill
            height={EXPAND_PLOT_MIN_PX}
            domain={shownDomain}
          />
        )}
      </ZoomLayer>
    </ChartExpand>
  );
}
