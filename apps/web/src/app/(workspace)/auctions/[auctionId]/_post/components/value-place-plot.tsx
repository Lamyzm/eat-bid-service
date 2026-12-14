/**
 * @module 책임: 개찰 뒤 값이 놓인 자리 그림 — 하한미달 띠·하한선·낙찰 점·내 값과 eatbid 값 표지·켜면 다른 업체 점·눈금 — 과 겹치지 않게 놓은
 * 이름표(또는 번호 표지)를 그린다. 이름표 배치는 `layoutDotLabels`가 정한다.
 */
'use client';

import { cn } from '@/shared/lib/cn';
import { PlotFrame } from '@/shared/ui/plot/plot-frame';
import { linearScale } from '@/shared/ui/plot/scale';

import { plotNumber } from '@/app/(workspace)/auctions/[auctionId]/_utils/decimal';
import type { PairedHighlight } from '../hooks/use-paired-highlight';
import { layoutDotLabels, type DotLabelInput } from '../utils/layout-dot-labels';
import { VALUE_PLACE_PLOT_HEIGHT } from '../utils/panel-heights';
import type { ValuePlaceView } from '../utils/post-view';

const H = VALUE_PLACE_PLOT_HEIGHT;
const DOT_Y = 118;
const LANE_Y = [92, 66] as const;
/** 번호 표지 줄이다. 번호를 쓸 때 남는 `낙찰 값` 이름표는 그 위 `NUMBERED_LABEL_Y`로 올린다. */
const NUMBER_Y = [108, 96, 84, 72] as const;
const NUMBERED_LABEL_Y = 54;
const AXIS_Y = H - 8;
const SIDE = 8;

/** 눈금은 0.1%p마다다. 좁은 그림(560px 미만)은 글이 붙지 않게 0.2%p마다 둔다. */
function ticksOf(min: number, max: number, width: number): number[] {
  const step = width < 560 ? 2 : 1;
  const ticks: number[] = [];
  for (let tenth = Math.ceil(min * 10); tenth <= Math.floor(max * 10 + 1e-6); tenth += 1)
    if (tenth % step === 0) ticks.push(tenth / 10);
  return ticks;
}

/** 다른 업체 점을 같은 자리에서 겹치지 않게 세 줄로 흩는다. 자리는 값 순서로 정해 그릴 때마다 같다. */
function jitter(index: number): number {
  return DOT_Y + 14 + (index % 3) * 7;
}

function Layers({
  width,
  view,
  showOthers,
  highlight
}: {
  readonly width: number;
  readonly view: ValuePlaceView;
  readonly showOthers: boolean;
  readonly highlight: PairedHighlight;
}) {
  const x = linearScale(
    [plotNumber(view.axis.min), plotNumber(view.axis.max)],
    [SIDE, width - SIDE]
  );
  const floorX = x.toPixel(plotNumber(view.floor));
  const labels: DotLabelInput[] = [
    ...(view.winning === null || view.winningText === null
      ? []
      : [
          {
            id: 'win',
            x: x.toPixel(plotNumber(view.winning)),
            name: null,
            tail: `낙찰 값 ${view.winningText}`,
            number: null
          }
        ]),
    ...view.marks.map((mark) => ({
      id: mark.id,
      x: x.toPixel(plotNumber(mark.rate)),
      name: mark.name,
      tail: mark.tail,
      number: mark.number
    }))
  ];
  const layout = layoutDotLabels(labels, width);
  const markById = new Map(view.marks.map((mark) => [mark.id, mark]));
  return (
    <g data-slot='value-place-plot' data-label-mode={layout.mode}>
      <rect
        x={SIDE}
        y={24}
        width={Math.max(0, floorX - SIDE)}
        height={DOT_Y + 32 - 24}
        className='fill-danger-weak'
      />
      <text x={SIDE + 6} y={DOT_Y + 26} className='fill-danger text-label'>
        하한미달
      </text>
      <line
        x1={floorX}
        x2={floorX}
        y1={14}
        y2={DOT_Y + 32}
        className='stroke-danger'
        strokeWidth={1.5}
      />
      <text x={floorX + 4} y={14} className='fill-danger text-label'>
        하한선 {view.floorText}
      </text>
      <line x1={SIDE} x2={width - SIDE} y1={DOT_Y} y2={DOT_Y} className='stroke-line' />
      {ticksOf(plotNumber(view.axis.min), plotNumber(view.axis.max), width).map((tick) => (
        <text
          key={tick}
          x={x.toPixel(tick)}
          y={AXIS_Y}
          textAnchor='middle'
          className='fill-ink-3 text-label tabular-nums'
        >
          {tick.toFixed(1)}%
        </text>
      ))}
      {showOthers
        ? view.others.map((rate, index) => (
            <circle
              key={`${rate}-${index}`}
              cx={x.toPixel(plotNumber(rate))}
              cy={jitter(index)}
              r={2.5}
              className='fill-ink-3'
            />
          ))
        : null}
      {layout.labels.map((label) => {
        const mark = markById.get(label.id);
        const y = layout.mode === 'numbered' ? NUMBERED_LABEL_Y : (LANE_Y[label.lane] ?? LANE_Y[0]);
        const active = mark !== undefined && highlight.businessId === mark.businessId;
        return (
          <g key={label.id} data-slot='dot-label' data-lane={label.lane}>
            <line x1={label.x} x2={label.x} y1={y + 4} y2={DOT_Y - 6} className='stroke-ink-3' />
            <text
              x={label.left + label.width / 2}
              y={y}
              textAnchor='middle'
              className={cn(
                'text-label font-semibold tabular-nums',
                mark?.kind === 'shown'
                  ? 'fill-brand-strong'
                  : mark?.under
                    ? 'fill-danger'
                    : 'fill-ink-1',
                active && 'underline'
              )}
            >
              {label.text}
            </text>
          </g>
        );
      })}
      {layout.numbered.map((item) => {
        const mark = markById.get(item.id);
        return (
          <text
            key={item.id}
            data-slot='dot-number'
            data-lane={item.lane}
            x={item.x}
            y={NUMBER_Y[item.lane] ?? NUMBER_Y[0]}
            textAnchor='middle'
            className={cn(
              'text-label font-bold tabular-nums',
              mark?.kind === 'shown' ? 'fill-brand-strong' : 'fill-ink-1'
            )}
          >
            {item.number}
          </text>
        );
      })}
      {view.winning === null ? null : (
        <circle
          cx={x.toPixel(plotNumber(view.winning))}
          cy={DOT_Y}
          r={4.5}
          className='fill-ink-1'
        />
      )}
      {view.marks.map((mark) => {
        const active = highlight.businessId === mark.businessId;
        return (
          <circle
            key={mark.id}
            data-slot='place-mark'
            cx={x.toPixel(plotNumber(mark.rate))}
            cy={DOT_Y}
            r={active ? 7 : 5}
            onPointerEnter={() => highlight.enter(mark.businessId)}
            onPointerLeave={highlight.leave}
            className={cn(
              mark.kind === 'shown' ? 'fill-brand stroke-brand' : 'fill-panel',
              mark.kind === 'mine' && (mark.under ? 'stroke-danger' : 'stroke-ink-1')
            )}
            strokeWidth={2}
          />
        );
      })}
    </g>
  );
}

export function ValuePlacePlot({
  view,
  showOthers,
  highlight,
  label
}: {
  readonly view: ValuePlaceView;
  readonly showOthers: boolean;
  readonly highlight: PairedHighlight;
  readonly label: string;
}) {
  return (
    <PlotFrame height={H} label={label}>
      {(width) => (
        <Layers width={width} view={view} showOthers={showOthers} highlight={highlight} />
      )}
    </PlotFrame>
  );
}
