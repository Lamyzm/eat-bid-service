/**
 * @module 책임: 학교 지난 공고 점 그림 — 하한미달 띠·하한선·가운데 점선·낙찰 점·고른 사업장의 넣은 자리·달 눈금·그림 위 범례, 그 뒤에 까는
 * 전국 낙찰 옅은 점과 품목 달별 가운데 선 — 을 그리고, 짚은 점의 팁을 단다. 점은 방향키로도 옮겨 짚고, 짚은 공고의 값은 범례 숫자로도 보인다. 크게 보기 판에서는 남은 자리를 채우고
 * 확대한 기간만 그린다(screen-system §9.6).
 */
'use client';

import { useState } from 'react';

import { cn } from '@/shared/lib/cn';

import { formatCount } from '@/shared/lib/number-format';
import { PlotFrame } from '@/shared/ui/plot/plot-frame';
import { PlotLegend } from '@/shared/ui/plot/plot-legend';
import { type PlotLegendRow, pickedLegend } from '@/shared/ui/plot/plot-legend-layout';
import { PlotTooltip } from '@/shared/ui/plot/plot-tooltip';
import { useZoomDragging } from '@/shared/ui/plot/zoom-layer';

import { useDotFocus } from '@/app/(workspace)/organizations/[organizationId]/_hooks/use-dot-focus';
import type {
  MonthTick,
  PastRow
} from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';
import { keyboardOrder, PAST_PLOT_HEIGHT, pastPlotModel } from '../utils/past-plot';
import { PAST_LEGEND_ONE_LINE_FROM, pastPicked } from '../utils/past-legend';
import { type TrendLine, trendLegendRows } from '../utils/national-trend';
import { NationalHaze, TrendLines } from './past-national-layers';
import { Dot, PairLines, Tip } from './past-plot-marks';

interface PastPlotProps {
  readonly rows: readonly PastRow[];
  readonly from: number;
  readonly to: number;
  readonly ticks: readonly MonthTick[];
  readonly top: number;
  readonly medianPp: string | null;
  readonly showAwards: boolean;
  /** 넣은 자리를 그릴 사업장이다. 범례에서 껐으면 null이다. */
  readonly business: { readonly businessId: string; readonly name: string } | null;
  readonly label: string;
  /** 그림 보기다. `gap`이면 고른 사업장이 넣은 공고만 내 점과 낙찰 점을 선으로 잇는다. */
  readonly view: 'dots' | 'gap';
  /** 세로 위 끝을 넘어 그리지 않은 낙찰 공고 수다. 있을 때만 그림 위 오른쪽 가장자리 안에 `↑ N건`을 둔다. */
  readonly overCount?: number;
  /** 그림 위 범례 줄(기본 값)이다. 짚은 공고가 있으면 그 공고 값으로 바꿔 보인다. */
  readonly legend: readonly PlotLegendRow[];
  /** 크게 보기 판에서 남은 세로 자리를 채운다. 이때 그림 최소 높이는 `minHeight`다. */
  readonly fill?: { readonly minHeight: number };
  /** 그림 틀 뒤에 까는 전국 낙찰 옅은 점(`[개찰 밀리초, %p, …]`)이다. 끄면 null이다. 세로 위 끝을 정하지 않는다. */
  readonly haze?: Float64Array | null;
  /**
   * 고른 품목의 달별 가운데 선(앞 셋)이다. 크게 보기에서만 준다 — 주면 품목 범례 칸을 선이 없어도 가장 많은 줄 수 높이로 비워 둔다(품목을
   * 고를 때 그림이 밀리지 않게, §9.6).
   */
  readonly trends?: readonly TrendLine[];
}

/**
 * 품목 범례 칸 높이다. 줄 하나가 가장 길 때(`품목 제한 없음 낙찰 값 가운데 +0.040%p`, 약 300px) 셋이 한 줄에 드는 폭(@5xl)부터 한 줄, 둘이 드는 폭
 * (@2xl)부터 두 줄, 그 아래(375)는 세 줄이다.
 */
const TREND_LEGEND_HEIGHT = 'h-20 @2xl/plot-legend:h-13 @5xl/plot-legend:h-6';

function PlotLayers({
  width,
  height: frameHeight,
  frame,
  props,
  held
}: {
  readonly width: number;
  readonly height: number;
  readonly frame: HTMLDivElement | null;
  readonly props: PastPlotProps;
  readonly held: readonly [string | null, (id: string | null) => void];
}) {
  const model = pastPlotModel({
    width,
    from: props.from,
    to: props.to,
    monthTicks: props.ticks,
    rows: props.rows,
    businessId: props.business?.businessId ?? null,
    showAwards: props.showAwards,
    medianPp: props.medianPp,
    top: props.top,
    view: props.view,
    height: frameHeight
  });
  const focus = useDotFocus(model.dots, keyboardOrder(model.dots), held);
  const active = focus.active;
  const { height } = model;
  return (
    <g
      tabIndex={0}
      role='group'
      aria-label='방향키로 점을 옮기면 공고마다 낙찰 값을 읽어 줘요'
      data-slot='school-past-plot'
      onPointerMove={focus.onPointerMove}
      onPointerLeave={focus.onPointerLeave}
      onKeyDown={focus.onKeyDown}
      onBlur={focus.onBlur}
      // 그림 안 초점 테두리는 검정이다 — 차트 판에 파랑은 내 점뿐이다(§9.6).
      className='cursor-crosshair outline-none focus-visible:[&>rect:first-child]:stroke-ink-1'
    >
      <rect x={0} y={0} width={width} height={height} fill='transparent' strokeWidth={2} rx={8} />
      <rect
        x={0}
        y={model.floorY}
        width={model.plotRight}
        height={model.bandBottom - model.floorY}
        className='fill-danger-weak'
      />
      <text x={8} y={model.bandBottom - 8} className='fill-danger text-label'>
        하한미달
      </text>
      {model.levels.map((level) => (
        <g key={level.label}>
          <line x1={0} x2={model.plotRight} y1={level.y} y2={level.y} className='stroke-line' />
          <text
            x={model.plotRight + 8}
            y={level.y + 4}
            className='fill-ink-3 text-label tabular-nums'
          >
            {level.label}
          </text>
        </g>
      ))}
      <line
        x1={0}
        x2={model.plotRight}
        y1={model.floorY}
        y2={model.floorY}
        className='stroke-danger'
        strokeWidth={1.5}
      />
      <text x={model.plotRight + 8} y={model.floorY + 4} className='fill-danger text-label'>
        하한선
      </text>
      {props.overCount === undefined || props.overCount === 0 ? null : (
        // 위 끝을 넘은 공고는 그림 위 오른쪽 가장자리 안 작은 표시로만 둔다(사장님 지적 12-16: 그림 위 설명 줄이 판을 두껍게 했다).
        // 낭독기는 판의 숨은 문장이 말한다(SVG 글의 aria-label은 읽히지 않는다).
        <text
          x={model.plotRight - 8}
          y={(model.levels.at(-1)?.y ?? 4) + 16}
          textAnchor='end'
          aria-hidden='true'
          className='fill-ink-2 text-label font-semibold tabular-nums'
        >
          ↑ {formatCount(props.overCount)}
        </text>
      )}
      {props.trends === undefined || props.trends.length === 0 ? null : (
        <TrendLines
          lines={props.trends}
          width={width}
          height={height}
          span={{ from: props.from, to: props.to, top: props.top }}
        />
      )}
      <PairLines pairs={model.pairs} plotRight={model.plotRight} />
      {model.medianY === null ? null : (
        <line
          x1={0}
          x2={model.plotRight}
          y1={model.medianY}
          y2={model.medianY}
          className='stroke-ink-1'
          strokeWidth={1.5}
          strokeDasharray='4 4'
        />
      )}
      {model.ticks.map((tick) => (
        <text
          key={tick.label}
          // 맨 왼쪽 달(`26년 1월`)은 가운데 맞춤이면 그림 왼쪽 끝 밖으로 잘린다. 왼쪽 맞춤으로 두면 이웃 달 글을 덮으므로
          // 가운데 맞춤을 지키고 글 반 폭만큼만 안으로 들인다.
          x={Math.max(tick.x, tick.label.length * 4 + 2)}
          y={height - 6}
          textAnchor='middle'
          className='fill-ink-3 text-label'
        >
          {tick.label}
        </text>
      ))}
      {/* 짚은 점 표지(시안 core9 school): 위에서 점까지 내려오는 세로 점선과 점을 두르는 고리. 커서가 정확히 점 위가 아니어도 어느 점을
          읽는지 보인다. */}
      {active === null ? null : (
        <g aria-hidden='true' data-slot='school-past-focus'>
          <line
            x1={active.x}
            x2={active.x}
            y1={model.levels.at(-1)?.y ?? 0}
            y2={model.bandBottom}
            className='stroke-ink-3'
            strokeDasharray='2 3'
          />
          <circle
            cx={active.x}
            cy={active.y}
            r={9}
            fill='none'
            className='stroke-ink-1'
            strokeWidth={1.5}
          />
        </g>
      )}
      {/* 내 사업장 점을 낙찰 점 위에 그린다 — 같은 자리에 겹쳐도 파랑이 가려지지 않게. */}
      {model.dots
        .toSorted((a, b) => Number(a.kind === 'own') - Number(b.kind === 'own'))
        .map((dot) => (
          <Dot key={dot.id} dot={dot} active={active?.id === dot.id} />
        ))}
      <text className='sr-only' aria-live='polite'>
        {active === null
          ? ''
          : active.kind === 'own'
            ? `${props.business?.name ?? ''} 내 값 ${active.own?.valueText ?? ''}, ${active.row.dateText} 개찰`
            : `낙찰 값 ${active.row.winningText ?? ''}, ${active.row.dateText} 개찰, 하한선과 차이 ${active.row.gapText ?? ''}`}
      </text>
      {/* 팁은 body 아래로 띄우는 포털이라 그림 안에 두어도 SVG에 HTML이 들어가지 않는다. */}
      <PlotTooltip frame={frame} point={active}>
        {active === null ? null : <Tip dot={active} businessName={props.business?.name ?? ''} />}
      </PlotTooltip>
    </g>
  );
}

export function PastPlot(props: PastPlotProps) {
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  // 짚은 점은 그림 밖 범례도 읽으므로 여기서 쥔다. 점 id는 낙찰 점이 공고 id, 내 점이 `own-공고 id`다.
  const [activeId, setActiveId] = useState<string | null>(null);
  const pickedRow =
    activeId === null
      ? undefined
      : props.rows.find((row) => row.auctionId === activeId.replace(/^own-/, ''));
  // 옆으로 끄는 동안 범례는 기본 값에 머문다 — 포인터가 지나는 막대 값이 범례에서 깜빡이면 고르는 범위 글과 다툰다.
  const dragging = useZoomDragging();
  const legend = pickedLegend(
    props.legend,
    pickedRow === undefined || dragging
      ? null
      : pastPicked(pickedRow, props.business?.businessId ?? null)
  );
  return (
    <div
      className={cn(
        'min-w-0 gap-1',
        props.fill === undefined ? 'grid grid-cols-1' : 'flex min-h-0 flex-1 flex-col'
      )}
    >
      <PlotLegend label='지난 공고 범례' rows={legend} oneLineFrom={PAST_LEGEND_ONE_LINE_FROM} />
      {props.trends === undefined ? null : (
        <PlotLegend
          label='품목별 낙찰 값 가운데 범례'
          rows={trendLegendRows(
            props.trends,
            pickedRow === undefined || dragging ? null : pickedRow.at
          )}
          reserve={TREND_LEGEND_HEIGHT}
        />
      )}
      <PlotFrame
        height={props.fill?.minHeight ?? PAST_PLOT_HEIGHT}
        fill={props.fill !== undefined}
        label={props.label}
        onFrame={setFrame}
        svgProps={{ role: 'group' }}
        renderBackground={
          props.haze === undefined || props.haze === null
            ? undefined
            : (width, height) => (
                <NationalHaze
                  points={props.haze ?? new Float64Array()}
                  width={width}
                  height={height}
                  span={{ from: props.from, to: props.to, top: props.top }}
                />
              )
        }
      >
        {(width, height) => (
          <PlotLayers
            width={width}
            height={height}
            frame={frame}
            props={props}
            held={[activeId, setActiveId]}
          />
        )}
      </PlotFrame>
    </div>
  );
}
