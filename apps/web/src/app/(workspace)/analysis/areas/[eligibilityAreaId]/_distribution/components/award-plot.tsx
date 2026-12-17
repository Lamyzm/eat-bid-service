/**
 * @module 책임: 지역 낙찰 점 그림 — 하한미달 띠·하한선·가운데 점선·낙찰 점(검정)·내 사업장이 넣은 자리(파랑, 하한미달은 빨강)·달 눈금·그림 위
 * 범례, 그 뒤에 까는 전국 낙찰 옅은 점 — 을 그리고 짚은 점의 팁을 단다. 점은 방향키로도 옮겨 짚는다. 학교·공고 상세 지난 낙찰 그림과 같은
 * 문법이다(screen-system §9.6). 크게 보기 판에서는 남은 자리를 채우고 확대한 기간만 그린다.
 */
'use client';

import { useState } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { PlotFrame } from '@/shared/ui/plot/plot-frame';
import { PlotLegend } from '@/shared/ui/plot/plot-legend';
import type { PlotLegendRow } from '@/shared/ui/plot/plot-legend-layout';
import { PlotTooltip } from '@/shared/ui/plot/plot-tooltip';
import { useDotFocus } from '@/shared/ui/plot/use-dot-focus';

import { Dot, Haze, mineGapText, Tip } from './award-plot-marks';
import {
  AWARD_PLOT_HEIGHT,
  awardPlotModel,
  keyboardOrder,
  type AwardDotSource,
  type MonthTick,
  type MyBidSource
} from '../utils/award-dots';

/** 범례 칸 높이다. 줄 넷(낙찰 값·내 값·가운데·전국 낙찰)이 375에서 두 줄, @3xl부터 한 줄에 든다. */
const LEGEND_HEIGHT = 'h-13 @3xl/plot-legend:h-6';

export interface AwardPlotProps {
  readonly awards: readonly AwardDotSource[];
  readonly mine: readonly MyBidSource[];
  readonly from: number;
  readonly to: number;
  readonly ticks: readonly MonthTick[];
  readonly top: number;
  readonly medianPp: string | null;
  readonly showAwards: boolean;
  readonly label: string;
  readonly legend: readonly PlotLegendRow[];
  /** 세로 위 끝을 넘어 그리지 않은 낙찰 공고 수다. 있을 때만 그림 위 오른쪽 안에 `↑ N건`을 둔다. */
  readonly overCount: number;
  /** 크게 보기 판에서 남은 세로 자리를 채운다. 이때 그림 최소 높이다. */
  readonly fill?: { readonly minHeight: number };
  /** 그림 틀 뒤에 까는 전국 낙찰 옅은 점(`[개찰 밀리초, %p, …]`)이다. 끄면 null이다. 세로 위 끝을 정하지 않는다. */
  readonly haze: Float64Array | null;
}

function PlotLayers({
  width,
  height: frameHeight,
  frame,
  props
}: {
  readonly width: number;
  readonly height: number;
  readonly frame: HTMLDivElement | null;
  readonly props: AwardPlotProps;
}) {
  const model = awardPlotModel({
    width,
    height: frameHeight,
    from: props.from,
    to: props.to,
    ticks: props.ticks,
    awards: props.awards,
    mine: props.mine,
    showAwards: props.showAwards,
    medianPp: props.medianPp,
    top: props.top
  });
  const focus = useDotFocus(model.dots, keyboardOrder(model.dots));
  const active = focus.active;
  const { height } = model;
  const topY = model.levels.at(-1)?.y ?? 0;
  return (
    <g
      tabIndex={0}
      role='group'
      aria-label='방향키로 점을 옮기면 공고마다 낙찰 값을 읽어 줘요'
      data-slot='area-award-plot'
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
      {props.overCount === 0 ? null : (
        <text
          x={model.plotRight - 8}
          y={topY + 16}
          textAnchor='end'
          aria-hidden='true'
          className='fill-ink-2 text-label font-semibold tabular-nums'
        >
          ↑ {formatCount(props.overCount)}
        </text>
      )}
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
          x={Math.max(tick.x, tick.label.length * 6 + 2)}
          y={height - 6}
          textAnchor='middle'
          className='fill-ink-3 text-label'
        >
          {tick.label}
        </text>
      ))}
      {active === null ? null : (
        <g aria-hidden='true'>
          <line
            x1={active.x}
            x2={active.x}
            y1={topY}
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
      {model.dots.map((dot) => (
        <Dot key={dot.id} dot={dot} active={active?.id === dot.id} />
      ))}
      <text className='sr-only' aria-live='polite'>
        {active === null
          ? ''
          : active.kind === 'mine'
            ? `${active.bid.businessName} 내 값, ${active.bid.dateText} 개찰, ${mineGapText(active.below, active.bid.gapText)}`
            : `${active.award.schoolName} 낙찰 값, ${active.award.dateText} 개찰, 하한선과 차이 ${active.award.gapText}`}
      </text>
      {/* 팁은 body 아래로 띄우는 포털이라 그림 안에 두어도 SVG에 HTML이 들어가지 않는다. */}
      <PlotTooltip frame={frame} point={active}>
        {active === null ? null : <Tip dot={active} />}
      </PlotTooltip>
    </g>
  );
}

export function AwardPlot(props: AwardPlotProps) {
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  return (
    <div
      className={cn(
        'min-w-0 gap-1',
        props.fill === undefined ? 'grid grid-cols-1' : 'flex min-h-0 flex-1 flex-col'
      )}
    >
      <PlotLegend label='지역 낙찰 값 범례' rows={props.legend} reserve={LEGEND_HEIGHT} />
      <PlotFrame
        height={props.fill?.minHeight ?? AWARD_PLOT_HEIGHT}
        fill={props.fill !== undefined}
        // 넓은 판에서는 2:1로 커진다 — 2560 이상 큰 열에서 340 높이로 두면 점이 가로로만 퍼져 납작하다.
        grow={props.fill === undefined}
        label={props.label}
        onFrame={setFrame}
        svgProps={{ role: 'group' }}
        renderBackground={
          props.haze === null
            ? undefined
            : (width, height) => (
                <Haze
                  points={props.haze ?? new Float64Array()}
                  width={width}
                  height={height}
                  span={{ from: props.from, to: props.to, top: props.top }}
                />
              )
        }
      >
        {(width, height) => (
          <PlotLayers width={width} height={height} frame={frame} props={props} />
        )}
      </PlotFrame>
    </div>
  );
}
