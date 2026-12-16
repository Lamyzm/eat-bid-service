/**
 * @module 책임: 학교 지난 공고 그림의 크게 보기 판 — 화면 안 띠와 같은 보기 분절(공고별 점·내 값과 낙찰 값, 주소 `plot`)과 회색 조건 단추,
 * 보이는 기간에서 다시 센 범례, 개찰 시각 가로 확대(끌기·휠·키·띠 단추) — 을 잇는다. 무거운 도구는 화면 안 그림에 두지 않고 여기만 둔다(#998).
 */
'use client';

import type { ComponentProps, ReactNode } from 'react';

import { ChartExpand, EXPAND_PLOT_MIN_PX } from '@/shared/ui/plot/chart-expand';
import type { PlotLegendRow } from '@/shared/ui/plot/plot-legend-layout';
import { useZoomDomain, type XDomain, ZoomLayer } from '@/shared/ui/plot/zoom-layer';

import { plotNumber } from '@/app/(workspace)/organizations/[organizationId]/_utils/decimal';
import { PAST_EXPAND_KEEP } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-search';
import type { PastRow } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';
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

export function PastExpand({
  schoolName,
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
  readonly from: number;
  readonly to: number;
  /** 화면 안 띠와 같은 보기 분절 단추다. */
  readonly band: ReactNode;
  /** 화면 안 띠와 같은 조건 단추(회색)와 좁은 띠에서 `⋯` 판에 넣을 몸통이다. */
  readonly more: ReactNode;
  readonly folded: ReactNode;
  readonly moreLabel: string;
  readonly plot: PlotProps;
  /** 주어진 공고로 범례 줄을 다시 센다. 확대하면 보이는 기간 안 공고만 넘긴다. */
  readonly legendOf: (rows: readonly PastRow[]) => readonly PlotLegendRow[];
}) {
  const full: XDomain = [from, to];
  const zoom = useZoomDomain(full, MIN_SPAN_MS);
  const [start, end] = zoom.domain;
  const inside = plot.rows.filter((row) => row.at >= start && row.at <= end);
  return (
    <ChartExpand
      title={`${schoolName}의 지난 공고`}
      zoom={zoom}
      rangeText={rangeOf(inside)}
      keep={PAST_EXPAND_KEEP}
      band={band}
      more={more}
      folded={folded}
      moreLabel={moreLabel}
    >
      <ZoomLayer zoom={zoom} inset={INSET}>
        <PastPlot
          {...plot}
          from={start}
          to={end}
          // 범례 건수와 위 끝 밖 건수는 보이는 기간 안에서만 센다 — 확대한 판에 범위 밖 공고까지 세면 그림과 맞지 않는다.
          legend={zoom.zoomed ? legendOf(inside) : plot.legend}
          overCount={inside.filter((row) => plotNumber(row.gapPp ?? '0') > plot.top).length}
          fill={{ minHeight: EXPAND_PLOT_MIN_PX }}
        />
      </ZoomLayer>
    </ChartExpand>
  );
}
