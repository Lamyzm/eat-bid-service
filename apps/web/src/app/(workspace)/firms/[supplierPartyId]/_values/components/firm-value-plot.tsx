/**
 * @module 책임: 이 업체가 넣은 값 판 — 개찰일 × 기초금액 대비 % 점 그림(낙찰 찬 검정·하한 위 찬 회색·하한미달 빈 빨강), 고른 공고 하나의 하한선
 * 눈금, 오른쪽 옆 분포 막대(0.1%p 칸), 그림 밖 셈 — 을 그린다. 공고가 5건 아래면 그림을 빼고 한 줄로 말한다(06 §6.3).
 */
'use client';

import { formatCount } from '@/shared/lib/number-format';
import { PlotFrame } from '@/shared/ui/plot/plot-frame';
import { linearScale } from '@/shared/ui/plot/scale';

import type {
  FirmValuesView,
  ValuePointView
} from '@/app/(workspace)/firms/[supplierPartyId]/_utils/firm-view';

const HEIGHT = 260;
const AXIS_RIGHT = 56;
const SIDE = 88;
/** 좁은 폭(휴대폰)에서는 옆 분포를 줄여 점 자리를 지킨다. */
const SIDE_NARROW = 40;
/** 달 이름 사이 최소 간격(px)이다. 좁으면 달을 건너뛰어 글이 겹치지 않게 한다. */
const TICK_GAP = 44;
const GAP = 12;
const TOP = 8;
const BOTTOM = 24;

const DOT: Record<ValuePointView['kind'], { r: number; className: string }> = {
  awarded: { r: 4.5, className: 'fill-ink-1' },
  above: { r: 3.5, className: 'fill-ink-2 opacity-70' },
  below: { r: 3.5, className: 'fill-panel stroke-danger stroke-[1.5]' },
  other: { r: 3, className: 'fill-panel stroke-ink-3' }
};

/** y 눈금 간격(%p)이다. 범위가 넓으면 넓힌다 — 눈금 글이 겹치지 않게. */
function yStep(span: number): number {
  if (span <= 1) return 0.2;
  if (span <= 3) return 0.5;
  return 1;
}

function Plot({
  view,
  width,
  height
}: {
  readonly view: FirmValuesView;
  readonly width: number;
  readonly height: number;
}) {
  const side = width < 560 ? SIDE_NARROW : SIDE;
  const plotRight = Math.max(40, width - AXIS_RIGHT - side - GAP);
  const x = linearScale(view.xDomain, [4, plotRight]);
  const y = linearScale(view.yDomain, [height - BOTTOM, TOP]);
  const step = yStep(view.yDomain[1] - view.yDomain[0]);
  const ticks: number[] = [];
  for (
    let value = Math.ceil(view.yDomain[0] / step) * step;
    value <= view.yDomain[1] + 1e-9;
    value += step
  )
    ticks.push(Math.round(value * 1000) / 1000);
  const maxBin = Math.max(1, ...view.bins.map((bin) => bin.count));
  const sideLeft = plotRight + GAP;
  const binHeight = Math.abs(
    y.toPixel(view.bins[0]?.from ?? 0) - y.toPixel((view.bins[0]?.from ?? 0) + 0.1)
  );
  // 점은 낙찰을 맨 위에 그린다 — 하한 위 점 무더기에 낙찰 점이 묻히지 않게.
  const order: ValuePointView['kind'][] = ['other', 'above', 'below', 'awarded'];
  return (
    <>
      {ticks.map((tick) => (
        <g key={tick}>
          <line
            x1={0}
            x2={width - AXIS_RIGHT + 4}
            y1={y.toPixel(tick)}
            y2={y.toPixel(tick)}
            className='stroke-line'
          />
          <text
            x={width}
            y={y.toPixel(tick) + 4}
            textAnchor='end'
            className='fill-ink-3 text-table tabular-nums'
          >
            {tick.toFixed(1)}%
          </text>
        </g>
      ))}
      {view.monthTicks
        .filter((_, index) => {
          const spacing =
            view.monthTicks.length < 2 ? Infinity : (plotRight - 4) / view.monthTicks.length;
          return index % Math.max(1, Math.ceil(TICK_GAP / spacing)) === 0;
        })
        .map((tick) => (
          <text
            key={tick.x}
            x={x.toPixel(tick.x)}
            y={height - 6}
            textAnchor='middle'
            className='fill-ink-3 text-table'
          >
            {tick.label}
          </text>
        ))}
      {view.bins.map((bin) =>
        bin.count === 0 ? null : (
          <rect
            key={bin.from}
            x={sideLeft}
            y={y.toPixel(bin.from + 0.1) + 0.5}
            width={(bin.count / maxBin) * side}
            height={Math.max(1, binHeight - 1)}
            className='fill-ink-3 opacity-40'
          />
        )
      )}
      {view.floorMark === null ? null : (
        <line
          x1={x.toPixel(view.floorMark.x) - 14}
          x2={x.toPixel(view.floorMark.x) + 14}
          y1={y.toPixel(view.floorMark.y)}
          y2={y.toPixel(view.floorMark.y)}
          className='stroke-danger stroke-2'
        />
      )}
      {order.map((kind) =>
        view.points
          .filter((point) => point.kind === kind)
          .map((point) => (
            <circle
              key={point.key}
              cx={x.toPixel(point.x)}
              cy={y.toPixel(point.y)}
              r={DOT[kind].r}
              className={DOT[kind].className}
            >
              <title>{point.label}</title>
            </circle>
          ))
      )}
    </>
  );
}

function Legend() {
  return (
    <ul className='flex flex-wrap gap-x-4 gap-y-1 text-table text-ink-2'>
      <li className='flex items-center gap-1.5'>
        <svg aria-hidden width='10' height='10'>
          <circle cx='5' cy='5' r='4.5' className='fill-ink-1' />
        </svg>
        낙찰
      </li>
      <li className='flex items-center gap-1.5'>
        <svg aria-hidden width='10' height='10'>
          <circle cx='5' cy='5' r='3.5' className='fill-ink-2 opacity-70' />
        </svg>
        하한 위
      </li>
      <li className='flex items-center gap-1.5'>
        <svg aria-hidden width='10' height='10'>
          <circle cx='5' cy='5' r='3.5' className='fill-panel stroke-danger stroke-[1.5]' />
        </svg>
        하한미달
      </li>
    </ul>
  );
}

export function FirmValuePlot({ view }: { readonly view: FirmValuesView }) {
  const peak = view.bins.reduce((best, bin) => (bin.count > best ? bin.count : best), 0);
  return (
    <section
      aria-labelledby='firm-values-title'
      data-slot='firm-values'
      className='grid min-w-0 grid-cols-1 content-start gap-3 rounded-panel bg-panel px-panel py-5 shadow-panel'
    >
      <div className='flex items-baseline justify-between gap-3'>
        <h2 id='firm-values-title' className='text-label font-bold text-ink-1'>
          넣은 값
        </h2>
        <span className='text-table text-ink-3'>기초금액 대비 %</span>
      </div>
      {view.tooFew ? (
        <p className='text-table text-ink-3'>넣은 공고가 5건이 안 돼 그림 없이 아래 표로 보여요.</p>
      ) : (
        <>
          <div className='flex flex-wrap items-center justify-between gap-x-4 gap-y-1'>
            <Legend />
            <span className='text-table text-ink-3'>가장 많이 넣은 구간 {formatCount(peak)}</span>
          </div>
          {view.floorMark === null ? null : (
            <p className='text-table font-semibold text-danger'>{view.floorMark.text}</p>
          )}
          <PlotFrame height={HEIGHT} grow label={view.summary}>
            {(width, height) => <Plot view={view} width={width} height={height} />}
          </PlotFrame>
          <p className='text-table text-ink-3'>
            {view.summary}
            {view.outside === 0 ? '' : `. 그림 밖 ${formatCount(view.outside)}`}
          </p>
        </>
      )}
    </section>
  );
}
