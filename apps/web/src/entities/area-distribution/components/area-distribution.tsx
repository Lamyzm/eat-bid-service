/**
 * @module 책임: 하한선 기준 낙찰 값 분포 그림 칸(그림 위 범례 칸과 세로축 이름·정한 높이의 그림 틀·짚은 막대나 내 점의 팁·범위 밖 건수 글·요약 글)을 그린다.
 * 막대와 점은 마우스로도, 틀에 초점을 둔 뒤 방향키로도 짚고, 짚은 값은 범례 숫자로도 보인다. 크게 보기 판에서는 남은 자리를 채우고 가로를
 * 확대한 범위로 그린다(screen-system §9.5·§9.6).
 */
'use client';

import { useMemo, useState } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { PlotLegend } from '@/shared/ui/plot/plot-legend';
import { FILL_PLOT_CLASS, growingPlotStyle } from '@/shared/ui/plot/plot-frame';
import { pickedLegend } from '@/shared/ui/plot/plot-legend-layout';
import { PlotTooltip } from '@/shared/ui/plot/plot-tooltip';
import { useZoomDragging } from '@/shared/ui/plot/zoom-layer';

import { type ChartTarget, useDistributionChart } from '../hooks/use-distribution-chart';
import {
  AREA_LEGEND_ONE_LINE_FROM,
  areaLegendEntries,
  binPicked,
  legendRowsOf,
  markPicked,
  type MarksToggle
} from '../utils/distribution-legend';
import { stackMarks } from '../utils/distribution-option';
import {
  binTip,
  type DistributionView,
  distributionSummary,
  foldedNote,
  markTip,
  zoomAxis
} from '../utils/distribution-view';

interface AreaDistributionProps {
  /** 렌더마다 새로 짓지 않는다 — 바뀌면 그림을 새로 만든다. */
  readonly view: DistributionView;
  /** 그림이 말하는 것 한 문장이다(예: `낙찰 값 분포`). 칸 제목과 같아도 된다. */
  readonly label: string;
  /** 범례의 `내 값` 줄 켜고 끄기다. 점이 없으면 null이다. */
  readonly marks: MarksToggle | null;
  /**
   * 그림 틀의 최소 높이(px)다. 범례 칸은 그 위에 따로 선다. 이 높이를 ECharts를 받기 전부터 차지해 아래 칸이 밀리지 않는다(CLS 0).
   * 넓은 판에서는 누적 곡선과 같은 2:1 꼴(`growingPlotStyle`)로 커진다.
   */
  readonly height?: number;
  /** 크게 보기 판에서 남은 세로 자리를 채운다. `height`는 그때 최소 높이다. */
  readonly fill?: boolean;
  /**
   * 넓은 판에서 2:1로 커질지다. 기본은 커진다. 판 안 첫 그림(심화 분석 내 지역·지역 상세)은 core9 시안처럼 `height`에 머물러 눈금과 내 값
   * 점 줄이 첫 화면에 든다(#1109) — 크게 보기 판이 넓게 보는 자리다.
   */
  readonly grow?: boolean;
  /** 크게 보기에서 확대한 가로 범위(하한선 위 %p)다. 비우면 표시 모델의 축 그대로다. */
  readonly domain?: readonly [number, number];
}

function tipOf(
  view: DistributionView,
  target: ChartTarget | null
): { title: string; lines: readonly string[] } | null {
  if (target === null) return null;
  if (target.kind === 'bin') {
    const bin = view.bins[target.index];
    if (bin === undefined) return null;
    const tip = binTip(bin, view.total);
    return { title: tip.title, lines: [tip.detail] };
  }
  const mark = view.marks[target.index];
  const sharing = stackMarks(view)[target.index]?.sharing ?? 1;
  return mark === undefined ? null : markTip(mark, sharing);
}

export function AreaDistribution({
  view: source,
  label,
  marks,
  height = 270,
  fill = false,
  grow = true,
  domain
}: AreaDistributionProps) {
  // 확대하면 축만 바꾼 모델로 그린다. 막대 셈은 그대로이고 범위 밖 막대는 그림 칸이 자른다.
  const view = useMemo(() => {
    if (domain === undefined) return source;
    const [from, to] = domain;
    // 범위 밖 내 점은 빼고 그린다 — 끝 칸에 모아 그리면 범위 밖 값이 그 칸 값처럼 보인다.
    const inside = source.marks.filter((mark) => {
      const gap = Number(mark.gapPp);
      return gap >= from && gap <= to;
    });
    return { ...source, axis: zoomAxis(from, to), marks: inside };
  }, [source, domain]);
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  const entries = areaLegendEntries(view, 'bars', marks?.count ?? view.marks.length);
  const { active, failed, onKeyDown, onBlur } = useDistributionChart(frame, view);
  const tip = tipOf(view, active);
  const pickedMark = active?.kind === 'mark' ? view.marks[active.index] : undefined;
  // 옆으로 끄는 동안 범례는 기본 값에 머문다 — 포인터가 지나는 막대 값이 범례에서 깜빡이면 고르는 범위 글과 다툰다.
  const dragging = useZoomDragging();
  const picked =
    active?.kind === 'bin'
      ? binPicked(view, active.index)
      : pickedMark === undefined
        ? null
        : markPicked(pickedMark);
  // 범위 밖 건수는 전체 축 기준이라 확대 중에는 두지 않는다 — 판 아래 확대 줄이 범위를 말한다.
  const overflow = domain === undefined ? view.overflowCount : 0;
  const folded = domain === undefined ? foldedNote(view) : null;
  return (
    <figure
      className={cn(
        'm-0 min-w-0 gap-1',
        fill ? 'flex min-h-0 flex-1 flex-col' : 'grid grid-cols-1'
      )}
    >
      {/* 세로축 이름은 범례 칸 끝에 둔다 — 축 이름에 줄을 따로 쓰면 그림 위가 두꺼워진다(사장님 지적 12-16). */}
      <PlotLegend
        label='낙찰 값 분포 범례'
        axis='낙찰 공고 수'
        oneLineFrom={AREA_LEGEND_ONE_LINE_FROM}
        rows={legendRowsOf(pickedLegend(entries, dragging ? null : picked), marks)}
      />
      {/* 틀에 초점을 두면 방향키로 막대·점을 하나씩 짚고, 짚은 것의 글을 낭독기가 읽는다(§9.5). 학교 점 그림의 `<g tabIndex>`와 같은 꼴이다. */}
      <div className={cn('relative', fill && 'flex min-h-0 flex-1 flex-col')}>
        {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- 그림 틀이 방향키로 막대·점을 짚는 자리라 키 사건을 받는다 */}
        <div
          ref={setFrame}
          role='group'
          aria-label={`${label} 그래프예요. 방향키로 막대와 점을 하나씩 읽을 수 있어요`}
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- 마우스 팁과 같은 글을 키보드로도 읽게 그림 틀이 초점을 받는다(§9.5)
          tabIndex={0}
          onKeyDown={onKeyDown}
          onBlur={onBlur}
          className={cn(
            'relative w-full cursor-crosshair rounded-chip outline-none',
            fill && FILL_PLOT_CLASS,
            // 그림 안 초점 테두리는 검정이다 — 차트 판에 파랑은 내 점뿐이다(§9.6).
            'focus-visible:ring-2 focus-visible:ring-ink-1 focus-visible:ring-offset-2 focus-visible:ring-offset-panel'
          )}
          style={fill ? { minHeight: height } : grow ? growingPlotStyle(height) : { height }}
        />
        {/* 축 오른쪽 끝을 넘은 공고는 그림 오른쪽 가장자리 안 작은 표시로만 둔다(사장님 지적 12-16: 그림 위 설명 줄이 판을 두껍게 했다). */}
        {overflow === 0 ? null : (
          <span
            aria-hidden='true'
            className='pointer-events-none absolute top-1 right-2 text-label font-semibold text-ink-2 tabular-nums'
          >
            → {formatCount(overflow)}
          </span>
        )}
      </div>
      <p aria-hidden='true' className='text-center text-label text-ink-3'>
        하한선보다 높은 정도(%p)
      </p>
      {/* 축 왼쪽 끝보다 아래로 넣은 내 값은 맨 왼쪽 칸에 모아 그린다. 점 자리만 보면 값을 오해하므로 글로 말한다(core9). */}
      {folded === null ? null : <p className='text-table text-ink-3'>{folded}</p>}
      <p className='sr-only' aria-live='polite'>
        {tip === null ? '' : [tip.title, ...tip.lines].join(', ')}
      </p>
      {/* 그림의 사실은 요약 글로도 둔다. 그림을 받지 못하면 빈 칸 대신 이 글을 보인다. */}
      <figcaption className={cn(failed ? 'text-table text-ink-2' : 'sr-only')}>
        {distributionSummary(view)}
      </figcaption>
      <PlotTooltip frame={frame} point={active}>
        {tip === null ? null : (
          <span className='flex flex-col gap-0.5 tabular-nums'>
            <span className='font-semibold text-ink-1'>{tip.title}</span>
            {tip.lines.map((line) => (
              <span key={line}>{line}</span>
            ))}
          </span>
        )}
      </PlotTooltip>
    </figure>
  );
}
