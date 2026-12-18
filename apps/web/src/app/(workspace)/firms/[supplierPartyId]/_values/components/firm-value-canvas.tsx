/**
 * @module 책임: 넣은 값 점 그림 한 장 — 기초금액 대비 % 눈금·달 이름·옆 분포 막대와 가장 많이 넣은 구간·결과마다 점 꼴, 짚은 점의 고리·그 공고
 * 하한선·팁 — 을 받은 개찰일 범위(확대 범위)로 그린다(시안 core9 firm). 화면 안 그림과 크게 보기 판이 같은 부품을 쓰고, 크게 보기·확대·짚은
 * 점 팁은 차트 조작부 문법을 따른다(screen-system §9.6).
 */
'use client';

import { type PointerEvent, useState } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { nearestPoint } from '@/shared/ui/plot/nearest-point';
import { PlotFrame } from '@/shared/ui/plot/plot-frame';
import { PlotTooltip } from '@/shared/ui/plot/plot-tooltip';
import { linearScale } from '@/shared/ui/plot/scale';

import {
  VALUE_BIN,
  type FirmValuesView,
  type ValueKind,
  type ValuePoint
} from '@/app/(workspace)/firms/[supplierPartyId]/_values/utils/present-firm-values';

/** 화면 안 그림의 높이다. 넓은 판에서는 2:1로 커진다. */
export const VALUE_PLOT_HEIGHT = 260;
/** 오른쪽 눈금 글 칸이다. 학교 지난 공고 그림(68)과 같다. */
const AXIS_RIGHT = 68;
/** 옆 분포 막대 칸이다. 좁은 폭에서는 줄여 점 자리를 지킨다. */
const SIDE = 72;
const SIDE_NARROW = 36;
const GAP = 10;
const TOP_PAD = 10;
const BOTTOM_PAD = 26;
/** 달 이름 사이 최소 간격(px)이다. 좁으면 달을 건너뛴다. */
const TICK_GAP = 44;
/** 포인터가 점에서 이만큼 넘게 떨어지면 팁을 닫는다. */
const HOVER_RADIUS = 24;

/** 점 꼴이다(시안 core9). 낙찰은 검정 큰 점, 하한 위는 진한 회색, 하한미달은 빨강 테두리 빈 점, 유찰·모름은 회색 테두리 빈 점이다. 파랑은 쓰지 않는다(차트 파랑은 내 점뿐, §9.3). */
export const DOT: Record<ValueKind, { readonly r: number; readonly className: string }> = {
  awarded: { r: 4.5, className: 'fill-ink-1' },
  above: { r: 3, className: 'fill-ink-2 opacity-80' },
  below: { r: 3, className: 'fill-panel stroke-danger' },
  other: { r: 3, className: 'fill-panel stroke-ink-3' }
};
/** 그리는 순서다. 낙찰을 맨 위에 그려 하한 위 점 무더기에 묻히지 않게 한다. */
const ORDER: readonly ValueKind[] = ['other', 'above', 'below', 'awarded'];

/** 세로 눈금 간격(%)이다. 범위가 넓으면 넓힌다. */
function stepOf(span: number): number {
  return span <= 3 ? 0.5 : 1;
}

function levelText(value: number): string {
  return `${value.toFixed(1)}%`;
}

interface Placed extends ValuePoint {
  readonly x: number;
  readonly y: number;
}

function Layers({
  view,
  from,
  to,
  width,
  height,
  frame
}: {
  readonly view: FirmValuesView;
  readonly from: number;
  readonly to: number;
  readonly width: number;
  readonly height: number;
  readonly frame: HTMLDivElement | null;
}) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const side = width < 560 ? SIDE_NARROW : SIDE;
  const plotRight = Math.max(40, width - AXIS_RIGHT - side - GAP);
  const x = linearScale([from, to], [4, plotRight]);
  const y = linearScale([view.bottom, view.top], [height - BOTTOM_PAD, TOP_PAD]);
  const step = stepOf(view.top - view.bottom);
  const levels: number[] = [];
  for (let value = Math.ceil(view.bottom / step) * step; value <= view.top + 1e-9; value += step)
    levels.push(Math.round(value * 1000) / 1000);
  const inside = view.points.filter((point) => point.at >= from && point.at <= to);
  const placed: Placed[] = ORDER.flatMap((kind) =>
    inside
      .filter((point) => point.kind === kind)
      .map((point) => ({ ...point, x: x.toPixel(point.at), y: y.toPixel(point.value) }))
  );
  // 같은 거리면 나중에 그린(위에 있는) 점이 이기게 뒤집어 찾는다.
  const active = placed.find((point) => point.id === activeId) ?? null;
  const onPointerMove = (event: PointerEvent<SVGGElement>) => {
    const box = event.currentTarget.ownerSVGElement?.getBoundingClientRect();
    if (box === undefined) return;
    const hit = nearestPoint(
      placed.toReversed(),
      event.clientX - box.left,
      event.clientY - box.top,
      HOVER_RADIUS
    );
    setActiveId(hit?.id ?? null);
  };
  const ticks = view.monthTicks.filter((tick) => tick.at >= from && tick.at <= to);
  const spacing = ticks.length < 2 ? Infinity : (plotRight - 4) / ticks.length;
  const every = Math.max(1, Math.ceil(TICK_GAP / spacing));
  const maxBin = Math.max(1, ...view.bins.map((bin) => bin.count));
  const sideLeft = plotRight + GAP;
  return (
    <g
      onPointerMove={onPointerMove}
      onPointerLeave={() => setActiveId(null)}
      className='cursor-crosshair'
    >
      <rect x={0} y={0} width={width} height={height} fill='transparent' />
      {levels.map((level) => (
        <g key={level}>
          <line
            x1={0}
            x2={plotRight}
            y1={y.toPixel(level)}
            y2={y.toPixel(level)}
            className='stroke-line'
          />
          <text
            x={width - AXIS_RIGHT + 8}
            y={y.toPixel(level) + 4}
            className='fill-ink-3 text-label tabular-nums'
          >
            {levelText(level)}
          </text>
        </g>
      ))}
      {view.bins.map((bin) =>
        bin.count === 0 ? null : (
          <rect
            key={bin.from}
            x={sideLeft}
            y={y.toPixel(bin.from + VALUE_BIN) + 0.5}
            width={(bin.count / maxBin) * side}
            height={Math.max(
              1,
              Math.abs(y.toPixel(bin.from) - y.toPixel(bin.from + VALUE_BIN)) - 1
            )}
            className={bin === view.mostBin ? 'fill-ink-3' : 'fill-ink-3 opacity-40'}
          />
        )
      )}
      {view.mostBin === null || side < SIDE ? null : (
        <text
          x={sideLeft + side}
          y={Math.max(12, y.toPixel(view.mostBin.from + VALUE_BIN) - 6)}
          textAnchor='end'
          className='fill-ink-3 text-label'
        >
          가장 많이 넣은 구간 {formatCount(view.mostBin.count)}
        </text>
      )}
      {ticks.map((tick, index) =>
        index % every === 0 ? (
          <text
            key={tick.at}
            x={Math.max(x.toPixel(tick.at), tick.label.length * 4 + 2)}
            y={height - 6}
            textAnchor='middle'
            className='fill-ink-3 text-label'
          >
            {tick.label}
          </text>
        ) : null
      )}
      {active === null ? null : (
        <g aria-hidden='true'>
          {/* 세로축이 넣은 값 그대로라 하한선은 공고마다 다르다 — 짚은 공고의 것만 그린다. */}
          <line
            x1={0}
            x2={plotRight}
            y1={y.toPixel(active.floor)}
            y2={y.toPixel(active.floor)}
            className='stroke-danger'
            strokeDasharray='4 3'
          />
          <text x={4} y={12} className='fill-danger text-label tabular-nums'>
            {active.floorText}
          </text>
          <line
            x1={active.x}
            x2={active.x}
            y1={TOP_PAD}
            y2={height - BOTTOM_PAD}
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
      {placed.map((point) => (
        <circle
          key={point.id}
          cx={point.x}
          cy={point.y}
          r={DOT[point.kind].r}
          className={DOT[point.kind].className}
        />
      ))}
      <PlotTooltip frame={frame} point={active}>
        {active === null ? null : (
          <div className='grid gap-0.5'>
            <p className='font-semibold'>{active.tip.title}</p>
            {active.tip.lines.map((line) => (
              <p key={line} className='tabular-nums'>
                {line}
              </p>
            ))}
          </div>
        )}
      </PlotTooltip>
    </g>
  );
}

export function FirmValueCanvas({
  view,
  from,
  to,
  fill
}: {
  readonly view: FirmValuesView;
  readonly from: number;
  readonly to: number;
  /** 크게 보기 판에서 남은 세로 자리를 채운다. 이때 최소 높이다. */
  readonly fill?: { readonly minHeight: number };
}) {
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  return (
    <PlotFrame
      height={fill?.minHeight ?? VALUE_PLOT_HEIGHT}
      grow={fill === undefined}
      fill={fill !== undefined}
      label={`${view.summary}. 그림 밖 ${formatCount(view.outside)}`}
      onFrame={setFrame}
    >
      {(width, height) => (
        <Layers view={view} from={from} to={to} width={width} height={height} frame={frame} />
      )}
    </PlotFrame>
  );
}
