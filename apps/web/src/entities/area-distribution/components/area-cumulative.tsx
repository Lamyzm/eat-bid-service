/**
 * @module 책임: 하한선 기준 낙찰 값 누적 곡선 칸(구간 경계마다 "이 자리 이상에서 낙찰된 공고 몫" 곡선·하한선·가운데 선·내 점·그림 안 범례·
 * 짚은 마디 팁)을 SVG로 그린다. 넓은 판에서는 2:1로 커진다. 분포 막대와 같은 가로축·같은 범례 줄 수·같은 높이라 보기를 바꿔도 아래 칸이 흔들리지 않는다. 마디·점은
 * 방향키로도 짚고, 짚은 값은 범례 숫자로도 보인다(screen-system §9.5·§9.6).
 */
'use client';

import { type KeyboardEvent, type PointerEvent, useMemo, useState } from 'react';

import { cn } from '@/shared/lib/cn';
import { nearestPoint } from '@/shared/ui/plot/nearest-point';
import { PlotFrame } from '@/shared/ui/plot/plot-frame';
import { PlotLegend } from '@/shared/ui/plot/plot-legend';
import { legendInset, pickedLegend } from '@/shared/ui/plot/plot-legend-layout';
import { PlotTooltip } from '@/shared/ui/plot/plot-tooltip';

import { type CumulativeTarget, cumulativePlot } from '../utils/cumulative-plot';
import { cumulativeSteps, cumulativeSummary } from '../utils/cumulative-view';
import {
  AREA_LEGEND_MAX_ROWS,
  areaLegendEntries,
  legendRowsOf,
  markPicked,
  type MarksToggle,
  stepPicked
} from '../utils/distribution-legend';
import type { DistributionView } from '../utils/distribution-view';

/** 포인터가 점에서 이만큼(px) 안이면 마디보다 내 점을 짚는다. */
const MARK_RADIUS = 10;

function Layers({
  width,
  height,
  inset,
  view,
  frame,
  active,
  setActive
}: {
  readonly width: number;
  readonly height: number;
  readonly inset: number;
  readonly view: DistributionView;
  readonly frame: HTMLDivElement | null;
  readonly active: CumulativeTarget | null;
  readonly setActive: (target: CumulativeTarget | null) => void;
}) {
  const steps = useMemo(() => cumulativeSteps(view), [view]);
  const plot = cumulativePlot({ view, steps, width, height, inset });
  const { order } = plot;
  const step = (delta: number) => {
    const index = order.findIndex((target) => target.id === active?.id);
    const next =
      index === -1
        ? delta > 0
          ? 0
          : order.length - 1
        : Math.min(order.length - 1, Math.max(0, index + delta));
    setActive(order[next] ?? null);
  };
  const onKeyDown = (event: KeyboardEvent<SVGGElement>) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') step(1);
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') step(-1);
    else if (event.key === 'Home') setActive(order[0] ?? null);
    else if (event.key === 'End') setActive(order.at(-1) ?? null);
    else if (event.key === 'Escape' && active !== null) setActive(null);
    else return;
    event.preventDefault();
  };
  const onPointerMove = (event: PointerEvent<SVGGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - box.left;
    const py = event.clientY - box.top;
    const mark = nearestPoint(plot.markTargets, px, py, MARK_RADIUS);
    if (mark !== null) return setActive(mark);
    // 마디는 가로 자리만으로 고른다 — 곡선 위아래 어디에 대도 그 자리의 몫을 읽는다.
    setActive(
      nearestPoint(
        plot.stepTargets.map((target) => ({ ...target, y: py })),
        px,
        py
      ) ?? null
    );
  };
  return (
    <g
      tabIndex={0}
      role='group'
      aria-label='낙찰 값 누적 곡선 그래프예요. 방향키로 하나씩 읽을 수 있어요'
      data-slot='area-cumulative'
      onPointerMove={onPointerMove}
      onPointerLeave={() => setActive(null)}
      onKeyDown={onKeyDown}
      onBlur={() => setActive(null)}
      // 그림 안 초점 테두리는 검정이다 — 차트 판에 파랑은 내 점뿐이다(§9.6).
      className='cursor-crosshair outline-none focus-visible:[&>rect:first-child]:stroke-ink-1'
    >
      <rect x={0} y={0} width={width} height={height} fill='transparent' strokeWidth={2} rx={8} />
      <rect
        x={4}
        y={plot.plotTop}
        width={Math.max(0, plot.floorX - 4)}
        height={plot.plotBottom - plot.plotTop}
        className='fill-danger-weak'
      />
      {plot.levels.map((level) => (
        <g key={level.label}>
          <line x1={4} x2={plot.plotRight} y1={level.y} y2={level.y} className='stroke-line' />
          <text
            x={plot.plotRight + 8}
            y={level.y + 4}
            className='fill-ink-3 text-label tabular-nums'
          >
            {level.label}
          </text>
        </g>
      ))}
      <line
        x1={plot.floorX}
        x2={plot.floorX}
        y1={plot.plotTop}
        y2={plot.plotBottom}
        className='stroke-danger'
        strokeWidth={1.5}
      />
      {plot.medianX === null ? null : (
        // 분포 막대의 가운데 점선과 같은 자리다 — 범례 `가운데` 줄이 두 보기에서 같은 선을 가리킨다.
        <line
          x1={plot.medianX}
          x2={plot.medianX}
          y1={plot.plotTop}
          y2={plot.plotBottom}
          className='stroke-ink-1'
          strokeWidth={1.5}
          strokeDasharray='4 4'
        />
      )}
      {plot.ticks.map((tick) => (
        <text
          key={tick.label}
          x={tick.x}
          y={height - 8}
          textAnchor={tick.end ? 'end' : 'middle'}
          className={cn(
            'text-label tabular-nums',
            tick.floor ? 'fill-danger font-semibold' : 'fill-ink-3'
          )}
        >
          {tick.label}
        </text>
      ))}
      <path
        d={plot.path}
        fill='none'
        className='stroke-ink-2'
        strokeWidth={2}
        strokeLinejoin='round'
      />
      {active === null ? null : (
        <g aria-hidden='true'>
          <line
            x1={active.x}
            x2={active.x}
            y1={plot.plotTop}
            y2={plot.plotBottom}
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
      {plot.markTargets.map((target) => (
        <circle
          key={target.id}
          cx={target.x}
          cy={target.y}
          r={active?.id === target.id ? 6 : 4.5}
          // 내 점은 하한 위면 파랑, 하한미달이면 빨강이다(screen-system §9.3).
          className={target.under ? 'fill-danger stroke-panel' : 'fill-brand stroke-panel'}
          strokeWidth={1.5}
        />
      ))}
      <text className='sr-only' aria-live='polite'>
        {active === null ? '' : [active.title, ...active.lines].join(', ')}
      </text>
      <PlotTooltip frame={frame} point={active} legendInset={inset}>
        {active === null ? null : (
          <span className='flex flex-col gap-0.5 tabular-nums'>
            <span className='font-semibold text-ink-1'>{active.title}</span>
            {active.lines.map((line) => (
              <span key={line}>{line}</span>
            ))}
          </span>
        )}
      </PlotTooltip>
    </g>
  );
}

export function AreaCumulative({
  view,
  marks,
  height = 270
}: {
  readonly view: DistributionView;
  /** 범례의 `내 값` 줄 켜고 끄기다. 점이 없으면 null이다. */
  readonly marks: MarksToggle | null;
  /** 범례를 뺀 그림의 최소 높이다. 분포 막대와 같다 — 보기를 바꿔도 아래 칸이 밀리지 않는다. */
  readonly height?: number;
}) {
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  const [active, setActive] = useState<CumulativeTarget | null>(null);
  const steps = useMemo(() => cumulativeSteps(view), [view]);
  const entries = areaLegendEntries(view, 'curve', marks?.count ?? view.marks.length);
  // 여백은 범례의 가장 많은 줄 수로 정한다 — 분포 막대와 같은 높이라 보기를 바꿔도 아래 칸이 흔들리지 않는다(§9.6).
  const inset = legendInset(AREA_LEGEND_MAX_ROWS);
  const pickedStep = active?.kind === 'step' ? steps[active.index] : undefined;
  const pickedMark = active?.kind === 'mark' ? view.marks[active.index] : undefined;
  const picked =
    pickedStep !== undefined
      ? stepPicked(pickedStep, view.total)
      : pickedMark !== undefined
        ? markPicked(pickedMark)
        : null;
  return (
    <figure className='m-0 min-w-0'>
      <p aria-hidden='true' className='mb-1 text-label text-ink-3'>
        이 값 이상으로 낙찰된 공고 비율
      </p>
      <div className='relative'>
        {/* 넓은 판에서는 분포 막대와 같은 2:1 꼴로 커진다 — 2560 화면에서 곡선이 납작하게 눌리지 않는다(§9.6). */}
        <PlotFrame
          height={height + inset}
          grow
          label='낙찰 값 누적 곡선'
          onFrame={setFrame}
          svgProps={{ role: 'group' }}
        >
          {(width, frameHeight) => (
            <Layers
              width={width}
              height={frameHeight}
              inset={inset}
              view={view}
              frame={frame}
              active={active}
              setActive={setActive}
            />
          )}
        </PlotFrame>
        <PlotLegend
          label='누적 곡선 범례'
          rows={legendRowsOf(pickedLegend(entries, picked), marks)}
        />
      </div>
      <p aria-hidden='true' className='mt-1 text-center text-label text-ink-3'>
        하한선보다 높은 정도(%p)
      </p>
      <figcaption className='sr-only'>{cumulativeSummary(view, steps)}</figcaption>
    </figure>
  );
}
