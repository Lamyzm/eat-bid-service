/**
 * @module 책임: 이 학교(와 켜면 지역) 지난 낙찰 점 그림 — 하한미달 띠·하한선·가운데 점선·점·달 눈금 — 을 그리고, 짚은 점의 팁을 단다. 점은
 * 방향키로도 옮겨 짚는다.
 */
'use client';

import { useState } from 'react';

import { PlotFrame } from '@/shared/ui/plot/plot-frame';
import { PlotTooltip } from '@/shared/ui/plot/plot-tooltip';

import { useDotFocus } from '../hooks/use-dot-focus';
import {
  keyboardOrder,
  PAST_PLOT_HEIGHT,
  pastPlotModel,
  type AreaDot,
  type PastDot
} from '../utils/past-plot';
import type { PastAwardsView, PastRow } from '../utils/past-view';

function Tip({ row, thisLabel }: { readonly row: PastRow; readonly thisLabel: string | null }) {
  return (
    <div className='grid gap-0.5 text-table tabular-nums'>
      <span className='font-semibold text-ink-1'>
        {row.dateText}
        {row.isThis ? ` · ${thisLabel ?? '이 공고'}` : ''}
      </span>
      <span>낙찰 값 {row.winningText}</span>
      <span>하한선과 차이 {row.gapText}</span>
      <span>참여 {row.bidderText}</span>
      {row.winnerMine !== null || row.winnerName !== null ? (
        <span>낙찰 업체 {row.winnerMine ?? row.winnerName}</span>
      ) : null}
    </div>
  );
}

function Dot({
  dot,
  active,
  thisLabel
}: {
  readonly dot: PastDot;
  readonly active: boolean;
  readonly thisLabel: string | null;
}) {
  if (dot.kind === 'area')
    return (
      <circle cx={dot.x} cy={dot.y} r={3} className='fill-panel stroke-ink-3' strokeWidth={1.2} />
    );
  if (dot.kind === 'this')
    return (
      <g>
        <circle cx={dot.x} cy={dot.y} r={7} className='fill-panel stroke-ink-1' strokeWidth={1.5} />
        <circle cx={dot.x} cy={dot.y} r={3} className='fill-ink-1' />
        {thisLabel === null ? null : (
          <text
            x={dot.x}
            y={dot.y - 13}
            textAnchor='end'
            className='fill-ink-1 text-label font-semibold'
          >
            {thisLabel}
          </text>
        )}
      </g>
    );
  return <circle cx={dot.x} cy={dot.y} r={active ? 5 : 3.5} className='fill-ink-1' />;
}

export function PastAwardsPlot({
  view,
  rows,
  area,
  medianPp,
  label,
  height = PAST_PLOT_HEIGHT,
  thisLabel = null
}: {
  readonly view: PastAwardsView;
  readonly rows: readonly PastRow[];
  readonly area: readonly AreaDot[];
  readonly medianPp: string | null;
  readonly label: string;
  readonly height?: number;
  /** 짚은 점 위 글(`이 공고`)이다. 개찰 전 그림은 짚을 공고가 없어 두지 않는다. */
  readonly thisLabel?: string | null;
}) {
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  return (
    <PlotFrame height={height} label={label} onFrame={setFrame} svgProps={{ role: 'group' }}>
      {(width) => (
        <PlotLayers
          width={width}
          height={height}
          view={view}
          rows={rows}
          area={area}
          medianPp={medianPp}
          frame={frame}
          thisLabel={thisLabel}
        />
      )}
    </PlotFrame>
  );
}

function PlotLayers({
  width,
  height,
  view,
  rows,
  area,
  medianPp,
  frame,
  thisLabel
}: {
  readonly width: number;
  readonly height: number;
  readonly view: PastAwardsView;
  readonly rows: readonly PastRow[];
  readonly area: readonly AreaDot[];
  readonly medianPp: string | null;
  readonly frame: HTMLDivElement | null;
  readonly thisLabel: string | null;
}) {
  const model = pastPlotModel({
    width,
    height,
    from: view.axis.from,
    to: view.axis.to,
    monthTicks: view.axis.ticks,
    rows,
    area,
    medianPp
  });
  const focus = useDotFocus(model.dots, keyboardOrder(model.dots));
  const activeRow = focus.active?.row ?? null;
  return (
    <g
      tabIndex={0}
      role='group'
      aria-label='방향키로 점을 옮기면 공고마다 낙찰 값을 읽어 줘요'
      data-slot='past-plot'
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
          strokeDasharray='4 3'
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
        <Dot
          key={dot.id}
          dot={dot}
          active={focus.active?.id === dot.id}
          thisLabel={dot.kind === 'this' ? thisLabel : null}
        />
      ))}
      <text className='sr-only' aria-live='polite'>
        {activeRow === null
          ? ''
          : `${activeRow.dateText} 낙찰 값 ${activeRow.winningText}, 하한선과 차이 ${activeRow.gapText}`}
      </text>
      {/* 팁은 body 아래로 띄우는 포털이라 그림 안에 두어도 SVG에 HTML이 들어가지 않는다. */}
      <PlotTooltip frame={frame} point={activeRow === null ? null : focus.active}>
        {activeRow === null ? null : <Tip row={activeRow} thisLabel={thisLabel} />}
      </PlotTooltip>
    </g>
  );
}
