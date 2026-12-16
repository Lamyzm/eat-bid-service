/**
 * @module 책임: 학교 지난 공고 그림의 크게 보기 판 — 화면 안 띠와 같은 보기 분절(공고별 점·내 값과 낙찰 값, 주소 `plot`)과 회색 조건 단추, 전국 낙찰
 * 거름 단추와 옅은 점(기본 켬)·고른 품목의 달별 가운데 선, 보이는 기간에서 다시 센 범례·가운데 값·세로 위 끝, 개찰 시각 가로 확대(끌기·휠·키·
 * 띠 단추) — 을 잇는다. 무거운 도구는 화면 안 그림에 두지 않고 여기만 둔다(#998).
 */
'use client';

import type { AwardPointPeriod } from '@eatbid/contracts/api/v1/analysis';
import { useQueryState } from 'nuqs';
import type { ComponentProps, ReactNode } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { ChartExpand, EXPAND_PLOT_MIN_PX } from '@/shared/ui/plot/chart-expand';
import { PLOT_SERIES_LINES, type PlotLegendRow } from '@/shared/ui/plot/plot-legend-layout';
import { useZoomDomain, type XDomain, ZoomLayer } from '@/shared/ui/plot/zoom-layer';

import { plotNumber } from '@/app/(workspace)/organizations/[organizationId]/_utils/decimal';
import { PAST_EXPAND_KEEP } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-search';
import type { PastRow } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';
import { useNationalLayer } from '../hooks/use-national-layer';
import { medianGap } from '../utils/filter-past';
import { trendLines } from '../utils/national-filter';
import { schoolTopPp } from '../utils/past-plot';
import {
  NationalFilterBody,
  NationalFilterChip,
  type NationalFilterModel
} from './national-filter';
import { PastPlot } from './past-plot';

/** 그림 칸 안쪽 여백(px)이다 — 가로 눈금은 왼쪽 6부터 오른쪽 세로 눈금 칸(68)+6 앞까지다(`past-plot.ts` PAD). */
const INSET = { left: 6, right: 74 } as const;
/** 가장 좁게 볼 기간(밀리초, 2주)이다. 그보다 좁히면 공고 한두 건만 남아 읽을 흐름이 없다. */
const MIN_SPAN_MS = 14 * 86_400_000;

type PlotProps = Omit<ComponentProps<typeof PastPlot>, 'from' | 'to' | 'fill'>;

/** 범위 안 첫 공고와 끝 공고의 개찰일이다. 공고가 없으면 비운다 — 날짜 글은 서버가 KST로 꼴을 맞춘 것만 쓴다. */
function rangeOf(inside: readonly PastRow[]): string {
  const sorted = inside.toSorted((a, b) => a.at - b.at);
  const first = sorted[0];
  const last = sorted.at(-1);
  if (first === undefined || last === undefined) return '공고 없음';
  return first === last ? `${first.dateText} 개찰` : `${first.dateText} ~ ${last.dateText} 개찰`;
}

/** 품목 선의 범례 줄이다. 선을 다 그리지 못했으면 마지막 줄이 몇 품목까지 그렸는지 말한다. */
function trendLegend(trends: ReturnType<typeof trendLines>): readonly PlotLegendRow[] {
  const rows: PlotLegendRow[] = trends.lines.map((line, index) => ({
    id: `trend-${line.token}`,
    swatch: (PLOT_SERIES_LINES[index] ?? PLOT_SERIES_LINES[0]).swatch,
    name: `${line.label} 가운데`,
    value: formatCount(line.count)
  }));
  if (trends.omitted > 0)
    rows.push({
      id: 'trend-omitted',
      swatch: 'none',
      name: `선은 앞 ${rows.length}개 품목만`,
      value: ''
    });
  return rows;
}

export function PastExpand({
  schoolName,
  period,
  from,
  to,
  band,
  more,
  folded,
  moreLabel,
  plot,
  legendOf
}: {
  readonly schoolName: string;
  /** 학교 그림의 기간이다. 전국 점도 같은 기간으로 읽는다. */
  readonly period: AwardPointPeriod;
  readonly from: number;
  readonly to: number;
  /** 화면 안 띠와 같은 보기 분절 단추다. */
  readonly band: ReactNode;
  /** 화면 안 띠와 같은 조건 단추(회색)와 좁은 띠에서 `⋯` 판에 넣을 몸통이다. */
  readonly more: ReactNode;
  readonly folded: ReactNode;
  readonly moreLabel: string;
  readonly plot: PlotProps;
  /** 주어진 공고와 가운데 값으로 범례 줄을 다시 센다. 확대하면 보이는 기간 안 공고만 넘긴다. */
  readonly legendOf: (
    rows: readonly PastRow[],
    medianPp: string | null
  ) => readonly PlotLegendRow[];
}) {
  const full: XDomain = [from, to];
  const zoom = useZoomDomain(full, MIN_SPAN_MS);
  const [start, end] = zoom.domain;
  const inside = plot.rows.filter((row) => row.at >= start && row.at <= end);
  // 판 부품은 닫혀 있어도 화면 띠 끝에 서 있다. 전국 점은 판이 열렸을 때(주소 `big=1`)만 읽는다.
  const [big] = useQueryState('big');
  const national = useNationalLayer(period, true, big === '1');
  const ready = national.state.kind === 'ready' ? national.state.data : null;
  // 확대하면 범례 건수·가운데 값·세로 위 끝을 보이는 기간 안 학교 점에서 다시 정한다 — 전체 기간 값을 그대로 쓰면 범위 밖 공고가 축을 끌어
  // 점이 아래로 몰린다(총괄 12-16). 확대하지 않았으면 화면 안 그림과 같은 값이다.
  const median = zoom.zoomed ? medianGap(inside) : plot.medianPp;
  const top = zoom.zoomed ? schoolTopPp(inside, plot.business?.businessId ?? null) : plot.top;
  const trends = trendLines(ready, national.filter.items);
  // 거름 단추는 전국 점을 켜고 받은 뒤에만 선다 — 칸 옆 건수가 없는 판을 열면 칸이 모두 막혀 보인다.
  const model: NationalFilterModel | null =
    ready === null
      ? null
      : {
          data: ready,
          areas: national.areas,
          items: national.filter.items,
          region: national.filter.region,
          setItems: national.filter.setItems,
          setRegion: national.filter.setRegion
        };
  return (
    <ChartExpand
      title={`${schoolName}의 지난 공고`}
      zoom={zoom}
      rangeText={rangeOf(inside)}
      keep={PAST_EXPAND_KEEP}
      band={band}
      more={
        // 학교 조건 단추와 전국 낙찰 거름 단추가 나란히 선다. 둘 다 회색이라 단추 글 첫머리(`전국 낙찰`)가 묶음을 가른다.
        <div className='flex min-w-0 items-center gap-1'>
          {more}
          {model === null ? null : <NationalFilterChip model={model} />}
        </div>
      }
      folded={
        <>
          {folded}
          {model === null ? null : (
            <div className='mt-2 border-t border-line pt-1'>
              <NationalFilterBody model={model} />
            </div>
          )}
        </>
      }
      moreLabel={moreLabel}
    >
      <ZoomLayer zoom={zoom} inset={INSET}>
        <PastPlot
          {...plot}
          from={start}
          to={end}
          top={top}
          medianPp={plot.medianPp === null ? null : median}
          // 범례 건수와 위 끝 밖 건수는 보이는 기간 안에서만 센다 — 확대한 판에 범위 밖 공고까지 세면 그림과 맞지 않는다.
          legend={[...(zoom.zoomed ? legendOf(inside, median) : plot.legend), national.legend]}
          overCount={inside.filter((row) => plotNumber(row.gapPp ?? '0') > top).length}
          fill={{ minHeight: EXPAND_PLOT_MIN_PX }}
          haze={ready === null || !national.filter.on ? null : ready.points}
          trends={{ lines: trends.lines, legend: trendLegend(trends) }}
        />
      </ZoomLayer>
    </ChartExpand>
  );
}
