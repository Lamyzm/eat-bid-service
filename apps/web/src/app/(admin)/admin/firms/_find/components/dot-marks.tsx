/**
 * @module 책임: 점 위에 눈금, 평균 선, 짚은 점과 고른 점의 고리, 짚은 업체의 설명을 그린다. 마우스로 누르거나 방향키로 옮겨 Enter를 누르면 그 업체를
 * 고른다. 선과 칠한 자리의 이름은 점을 가리지 않게 그림 위의 범례에 적는다(#1676).
 */
'use client';

import { useMemo, type KeyboardEvent, type MouseEvent } from 'react';

import { groupDigits } from '@/shared/lib/number-format';
import { nearestPoint } from '@/shared/ui/plot/nearest-point';
import { PlotTooltip } from '@/shared/ui/plot/plot-tooltip';
import { useDotFocus } from '@/shared/ui/plot/use-dot-focus';

import { dotPlot, type DotPlotInput, type FirmDot } from '../utils/dot-plot';

/** 누른 자리에서 이 거리(px) 안의 가장 가까운 점을 고른다. */
const REACH = 24;

interface DotMarksProps {
  readonly input: DotPlotInput;
  readonly width: number;
  readonly height: number;
  readonly frame: HTMLDivElement | null;
  readonly pinnedId: string | null;
  readonly onPin: (id: string) => void;
}

export function DotMarks({ input, width, height, frame, pinnedId, onPin }: DotMarksProps) {
  const plot = useMemo(() => dotPlot({ ...input, width, height }), [input, width, height]);
  const order = useMemo(() => plot.dots.toSorted((left, right) => left.x - right.x), [plot]);
  const focus = useDotFocus<FirmDot>(plot.dots, order);
  const { active } = focus;
  const pinned = plot.dots.find(({ id }) => id === pinnedId) ?? null;
  const onClick = (event: MouseEvent<SVGGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const near = nearestPoint(plot.dots, event.clientX - box.left, event.clientY - box.top, REACH);
    if (near !== null) onPin(near.id);
  };
  const onKeyDown = (event: KeyboardEvent<SVGGElement>) => {
    if (active !== null && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      onPin(active.id);
      return;
    }
    focus.onKeyDown(event);
  };
  return (
    <g
      tabIndex={0}
      role='group'
      aria-label='방향키로 점을 옮기면 업체마다 투찰 수와 낙찰 수를 읽어 주고, Enter를 누르면 그 업체를 아래에 보여 줘요'
      onPointerMove={focus.onPointerMove}
      onPointerLeave={focus.onPointerLeave}
      onKeyDown={onKeyDown}
      onBlur={focus.onBlur}
      onClick={onClick}
      className='cursor-pointer outline-none focus-visible:[&>rect:first-child]:stroke-ink-1'
    >
      <rect width={width} height={height} fill='transparent' strokeWidth={2} rx={8} />
      {plot.percentTicks.map(({ at, label }) => (
        <g key={label}>
          <line x1={plot.left} x2={plot.right} y1={at} y2={at} className='stroke-line' />
          <text
            x={plot.left - 8}
            y={at + 4}
            textAnchor='end'
            className='fill-ink-2 text-label tabular-nums'
          >
            {label}
          </text>
        </g>
      ))}
      {plot.bidTicks.map(({ at, label }) => (
        <text
          key={label}
          x={at}
          y={height - 8}
          textAnchor={at > plot.right - 20 ? 'end' : 'middle'}
          className='fill-ink-2 text-label tabular-nums'
        >
          {label}
        </text>
      ))}
      <line
        x1={plot.left}
        x2={plot.right}
        y1={plot.averageY}
        y2={plot.averageY}
        className='stroke-ink-4'
        strokeWidth={1.5}
      />
      {pinned === null ? null : <Ring dot={pinned} width={2.5} />}
      {active === null ? null : <Ring dot={active} width={1.5} />}
      <text className='sr-only' aria-live='polite'>
        {active === null ? '' : `${active.row.name}, ${factsOf(active)}`}
      </text>
      <PlotTooltip frame={frame} point={active}>
        {active === null ? null : (
          <div className='grid gap-0.5 text-table tabular-nums'>
            <span className='font-semibold text-ink-1'>{active.row.name}</span>
            <span>{active.row.placeText}</span>
            <span>{factsOf(active)}</span>
          </div>
        )}
      </PlotTooltip>
    </g>
  );
}

function factsOf({ row: { firm } }: FirmDot): string {
  return `투찰 ${groupDigits(firm.bidCount)}건, 낙찰 ${groupDigits(firm.awardedCount)}건, 참여 업체 평균 ${groupDigits(firm.averageAwardCount)}건`;
}

function Ring({ dot, width }: { readonly dot: FirmDot; readonly width: number }) {
  return (
    <circle
      aria-hidden
      cx={dot.x}
      cy={dot.y}
      r={9}
      fill='none'
      className='stroke-ink-1'
      strokeWidth={width}
    />
  );
}
