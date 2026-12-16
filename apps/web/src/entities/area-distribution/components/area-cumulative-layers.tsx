/**
 * @module 책임: 누적 곡선 그림 틀 안의 SVG 층 — 하한미달 면·몫 눈금·하한선·가운데 선·곡선·짚은 자리 표지·내 점·팁 — 을 그리고, 마우스와
 * 방향키로 마디·내 점을 짚는 일을 맡는다. 좌표는 `cumulative-plot`이, 범례와 짚은 상태는 바깥 칸(`area-cumulative`)이 쥔다.
 */
'use client';

import { type KeyboardEvent, type PointerEvent, useId, useMemo } from 'react';

import { cn } from '@/shared/lib/cn';
import { nearestPoint } from '@/shared/ui/plot/nearest-point';
import { PlotTooltip } from '@/shared/ui/plot/plot-tooltip';

import { type CumulativeTarget, cumulativePlot } from '../utils/cumulative-plot';
import { cumulativeSteps } from '../utils/cumulative-view';
import type { DistributionView } from '../utils/distribution-view';

/** 포인터가 점에서 이만큼(px) 안이면 마디보다 내 점을 짚는다. */
const MARK_RADIUS = 10;

export function CumulativeLayers({
  width,
  height,
  view,
  frame,
  active,
  setActive,
  domain
}: {
  readonly width: number;
  readonly height: number;
  readonly view: DistributionView;
  readonly frame: HTMLDivElement | null;
  readonly active: CumulativeTarget | null;
  readonly setActive: (target: CumulativeTarget | null) => void;
  readonly domain: readonly [number, number] | undefined;
}) {
  const steps = useMemo(() => cumulativeSteps(view), [view]);
  const plot = cumulativePlot({ view, steps, width, height, domain });
  const clipId = useId();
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
    // 조합 키(Shift+←/→ 옮기기, Ctrl 확대 등)는 그림을 품은 판·브라우저의 몫이다.
    if (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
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
      {plot.underRight === null ? null : (
        <rect
          x={plot.plotLeft}
          y={plot.plotTop}
          width={Math.max(0, plot.underRight - plot.plotLeft)}
          height={plot.plotBottom - plot.plotTop}
          className='fill-danger-weak'
        />
      )}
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
      {plot.floorX === null ? null : (
        <line
          x1={plot.floorX}
          x2={plot.floorX}
          y1={plot.plotTop}
          y2={plot.plotBottom}
          className='stroke-danger'
          strokeWidth={1.5}
        />
      )}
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
      {/* 확대하면 곡선이 그림 칸 밖으로 이어진다. 칸 밖은 잘라 눈금 칸·축 글 위에 선이 걸리지 않게 한다. */}
      <clipPath id={clipId}>
        <rect
          x={plot.plotLeft}
          y={0}
          width={Math.max(0, plot.plotRight - plot.plotLeft)}
          height={height}
        />
      </clipPath>
      <path
        clipPath={`url(#${clipId})`}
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
      <PlotTooltip frame={frame} point={active}>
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
