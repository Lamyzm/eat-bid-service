/**
 * @module 책임: 학교 지난 공고 점 그림 — 하한미달 띠·하한선·가운데 점선·낙찰 점·고른 사업장의 넣은 자리·달 눈금 — 을 그리고, 짚은 점의 팁을
 * 단다. 점은 방향키로도 옮겨 짚는다.
 */
'use client';

import { useState } from 'react';

import { PlotFrame } from '@/shared/ui/plot/plot-frame';
import { PlotTooltip } from '@/shared/ui/plot/plot-tooltip';

import { useDotFocus } from '@/app/(workspace)/organizations/[organizationId]/_hooks/use-dot-focus';
import type {
  MonthTick,
  PastRow
} from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';
import { keyboardOrder, PAST_PLOT_HEIGHT, pastPlotModel, type PastDot } from '../utils/past-plot';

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
}

function Tip({ dot, businessName }: { readonly dot: PastDot; readonly businessName: string }) {
  const { row } = dot;
  if (dot.kind === 'own')
    return (
      <div className='grid gap-0.5 text-table tabular-nums'>
        <span className='font-semibold text-ink-1'>{row.dateText} 개찰</span>
        <span>
          {businessName} 넣은 값 {dot.own?.valueText ?? '–'}
        </span>
        <span>{dot.below ? '하한미달' : '하한선 위'}</span>
      </div>
    );
  return (
    <div className='grid gap-0.5 text-table tabular-nums'>
      <span className='font-semibold text-ink-1'>{row.dateText} 개찰</span>
      <span>낙찰 값 {row.winningText}</span>
      <span>하한선과 차이 {row.gapText}</span>
      <span>참여 {row.biddersText}</span>
      {row.winnerName === null ? null : <span>낙찰 업체 {row.winnerName}</span>}
    </div>
  );
}

function Dot({ dot, active }: { readonly dot: PastDot; readonly active: boolean }) {
  if (dot.kind === 'own')
    return (
      <circle
        cx={dot.x}
        cy={dot.y}
        r={active ? 5.5 : 4}
        className={dot.below ? 'fill-panel stroke-danger' : 'fill-panel stroke-ink-2'}
        strokeWidth={2}
      />
    );
  return (
    <circle
      cx={dot.x}
      cy={dot.y}
      r={active ? 6 : 4.5}
      className='fill-ink-1 stroke-panel'
      strokeWidth={2}
    />
  );
}

function PlotLayers({
  width,
  frame,
  props
}: {
  readonly width: number;
  readonly frame: HTMLDivElement | null;
  readonly props: PastPlotProps;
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
    top: props.top
  });
  const focus = useDotFocus(model.dots, keyboardOrder(model.dots));
  const active = focus.active;
  const height = PAST_PLOT_HEIGHT;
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
      className='outline-none focus-visible:[&>rect:first-child]:stroke-brand'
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
          x={tick.x}
          y={height - 6}
          textAnchor='middle'
          className='fill-ink-3 text-label'
        >
          {tick.label}
        </text>
      ))}
      {model.dots.map((dot) => (
        <Dot key={dot.id} dot={dot} active={active?.id === dot.id} />
      ))}
      <text className='sr-only' aria-live='polite'>
        {active === null
          ? ''
          : active.kind === 'own'
            ? `${active.row.dateText} ${props.business?.name ?? ''} 넣은 값 ${active.own?.valueText ?? ''}`
            : `${active.row.dateText} 낙찰 값 ${active.row.winningText ?? ''}, 하한선과 차이 ${active.row.gapText ?? ''}`}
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
  return (
    <PlotFrame
      height={PAST_PLOT_HEIGHT}
      label={props.label}
      onFrame={setFrame}
      svgProps={{ role: 'group' }}
    >
      {(width) => <PlotLayers width={width} frame={frame} props={props} />}
    </PlotFrame>
  );
}
