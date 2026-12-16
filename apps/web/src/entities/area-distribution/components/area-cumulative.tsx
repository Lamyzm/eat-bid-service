/**
 * @module 책임: 하한선 기준 낙찰 값 누적 곡선 칸(구간 경계마다 "이 자리 이상에서 낙찰된 공고 몫" 곡선·하한선·내 점·짚은 마디 팁)을 SVG로
 * 그린다. 분포 막대와 같은 가로축·같은 높이라 보기 탭을 바꿔도 아래 칸이 흔들리지 않는다. 마디·점은 방향키로도 짚는다(§9.5).
 */
'use client';

import { type KeyboardEvent, type PointerEvent, useMemo, useState } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { nearestPoint } from '@/shared/ui/plot/nearest-point';
import { PlotFrame } from '@/shared/ui/plot/plot-frame';
import { PlotTooltip } from '@/shared/ui/plot/plot-tooltip';
import { linearScale } from '@/shared/ui/plot/scale';

import {
  cumulativeSteps,
  cumulativeSummary,
  markStep,
  shareText,
  stepPhrase,
  stepTip
} from '../utils/cumulative-view';
import { type DistributionView, isUnderFloor, markTip } from '../utils/distribution-view';

const PAD = { left: 4, right: 44, top: 16, bottom: 28 } as const;

/** 내 점 팁 끝줄이다. 점이 선 마디(그 값을 품은 구간의 왼쪽 경계) 자리를 이름으로 붙여 그 자리 이상에서 낙찰된 공고 수와 몫을 말한다. */
function edgeLine(
  edge: { readonly atOrAbovePp: string; readonly count: number },
  total: number
): string {
  return `${stepPhrase(edge.atOrAbovePp)} ${formatCount(edge.count)} (${shareText(edge.count, total)})`;
}
/** 포인터가 점에서 이만큼(px) 안이면 마디보다 내 점을 짚는다. */
const MARK_RADIUS = 10;

interface Target {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly title: string;
  readonly lines: readonly string[];
  readonly kind: 'step' | 'mark';
  readonly under: boolean;
}

function Layers({
  width,
  height,
  view,
  frame,
  active,
  setActive
}: {
  readonly width: number;
  readonly height: number;
  readonly view: DistributionView;
  readonly frame: HTMLDivElement | null;
  readonly active: Target | null;
  readonly setActive: (target: Target | null) => void;
}) {
  const steps = useMemo(() => cumulativeSteps(view), [view]);
  const plotRight = Math.max(1, width - PAD.right);
  const x = linearScale([Number(view.axis.minPp), Number(view.axis.maxPp)], [PAD.left, plotRight]);
  const y = linearScale([0, 1], [height - PAD.bottom, PAD.top]);
  const total = Math.max(1, view.total);
  const stepTargets: Target[] = steps.map((step) => ({
    id: `step-${step.atOrAbovePp}`,
    x: x.toPixel(Number(step.atOrAbovePp)),
    y: y.toPixel(step.count / total),
    kind: 'step',
    under: false,
    ...stepTip(step, view.total)
  }));
  const minPp = Number(view.axis.minPp);
  const maxPp = Number(view.axis.maxPp);
  // 그린 선 위 높이다. 마디 사이는 그린 직선을 따른다 — 점이 제 값 자리에 서되 선에서 떨어져 뜨지 않게 한다.
  const lineY = (pp: number): number => {
    const px = x.toPixel(pp);
    const first = stepTargets[0];
    if (first === undefined) return y.toPixel(0);
    if (px <= first.x) return first.y;
    for (let index = 1; index < stepTargets.length; index += 1) {
      const left = stepTargets[index - 1];
      const right = stepTargets[index];
      if (left === undefined || right === undefined || px > right.x) continue;
      return left.y + ((right.y - left.y) * (px - left.x)) / Math.max(1, right.x - left.x);
    }
    return stepTargets.at(-1)?.y ?? y.toPixel(0);
  };
  const markTargets: Target[] = view.marks.map((mark, index) => {
    const edge = markStep(mark, steps);
    const pp = Math.min(maxPp, Math.max(minPp, Number(mark.gapPp)));
    const tip = markTip(mark, 1);
    // 점은 제 값 자리(분포 막대와 같은 가로)에 선다. 팁 끝줄은 그 값이 든 칸의 왼쪽 경계 자리를 이름으로 말한다.
    return {
      id: `mark-${index}`,
      x: x.toPixel(pp),
      y: lineY(pp),
      kind: 'mark',
      under: isUnderFloor(mark),
      title: tip.title,
      // 하한미달 값은 마디(하한선부터) 밖이라 끝줄을 두지 않는다 — 첫 줄 `하한선보다 N%p 낮아요`가 자리를 말한다.
      lines: isUnderFloor(mark) ? tip.lines : [...tip.lines, edgeLine(edge, view.total)]
    };
  });
  const order = [...stepTargets, ...markTargets].toSorted(
    (left, right) =>
      left.x - right.x || Number(left.kind === 'mark') - Number(right.kind === 'mark')
  );
  const path = stepTargets
    .map((target, index) => `${index === 0 ? 'M' : 'L'}${target.x},${target.y}`)
    .join(' ');
  const floorX = x.toPixel(0);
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
    const mark = nearestPoint(markTargets, px, py, MARK_RADIUS);
    if (mark !== null) return setActive(mark);
    // 마디는 가로 자리만으로 고른다 — 곡선 위아래 어디에 대도 그 자리의 몫을 읽는다.
    setActive(
      nearestPoint(
        stepTargets.map((target) => ({ ...target, y: py })),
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
      className='cursor-crosshair outline-none focus-visible:[&>rect:first-child]:stroke-brand'
    >
      <rect x={0} y={0} width={width} height={height} fill='transparent' strokeWidth={2} rx={8} />
      <rect
        x={PAD.left}
        y={PAD.top}
        width={Math.max(0, floorX - PAD.left)}
        height={height - PAD.top - PAD.bottom}
        className='fill-danger-weak'
      />
      {[0, 0.5, 1].map((share) => (
        <g key={share}>
          <line
            x1={PAD.left}
            x2={plotRight}
            y1={y.toPixel(share)}
            y2={y.toPixel(share)}
            className='stroke-line'
          />
          <text
            x={plotRight + 8}
            y={y.toPixel(share) + 4}
            className='fill-ink-3 text-label tabular-nums'
          >
            {`${share * 100}%`}
          </text>
        </g>
      ))}
      <line
        x1={floorX}
        x2={floorX}
        y1={PAD.top}
        y2={height - PAD.bottom}
        className='stroke-danger'
        strokeWidth={1.5}
      />
      {view.axis.ticksPp.map((tick) => (
        <text
          key={tick}
          x={x.toPixel(Number(tick))}
          y={height - 8}
          textAnchor={Number(tick) === Number(view.axis.maxPp) ? 'end' : 'middle'}
          className={cn(
            'text-label tabular-nums',
            Number(tick) === 0 ? 'fill-danger font-semibold' : 'fill-ink-3'
          )}
        >
          {Number(tick) === 0 ? '0' : `+${Number(tick)}%p`}
        </text>
      ))}
      <path d={path} fill='none' className='stroke-ink-2' strokeWidth={2} strokeLinejoin='round' />
      {active === null ? null : (
        <g aria-hidden='true'>
          <line
            x1={active.x}
            x2={active.x}
            y1={PAD.top}
            y2={height - PAD.bottom}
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
      {markTargets.map((target) => (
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

export function AreaCumulative({
  view,
  height = 270
}: {
  readonly view: DistributionView;
  /** 분포 막대와 같은 높이다 — 보기 탭을 바꿔도 아래 칸이 밀리지 않는다. */
  readonly height?: number;
}) {
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  const [active, setActive] = useState<Target | null>(null);
  const steps = useMemo(() => cumulativeSteps(view), [view]);
  return (
    <figure className='m-0 min-w-0'>
      <p aria-hidden='true' className='mb-1 text-label text-ink-3'>
        이 값 이상으로 낙찰된 공고 비율
      </p>
      <PlotFrame
        height={height}
        label='낙찰 값 누적 곡선'
        onFrame={setFrame}
        svgProps={{ role: 'group' }}
      >
        {(width) => (
          <Layers
            width={width}
            height={height}
            view={view}
            frame={frame}
            active={active}
            setActive={setActive}
          />
        )}
      </PlotFrame>
      <p aria-hidden='true' className='mt-1 text-center text-label text-ink-3'>
        하한선보다 높은 정도(%p)
      </p>
      <figcaption className='sr-only'>{cumulativeSummary(view, steps)}</figcaption>
    </figure>
  );
}
