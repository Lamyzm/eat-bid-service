/**
 * @module 책임: 하한선 둘레 분포 판 — 0.02%p 칸 막대, 하한선·내 사업장 표지, 범위 밖 건수, 아래 숫자 줄 — 을 그린다.
 */
'use client';

import { PlotFrame } from '@/shared/ui/plot/plot-frame';
import { linearScale } from '@/shared/ui/plot/scale';
import { StatStrip } from '@/shared/ui/stat-strip';

import { plotNumber } from '@/app/(workspace)/auctions/[auctionId]/_utils/decimal';
import { FLOOR_SPREAD_PLOT_HEIGHT } from '../utils/panel-heights';
import type { FloorSpreadView } from '../utils/post-view';

const H = FLOOR_SPREAD_PLOT_HEIGHT;
const BASE_Y = H - 22;
const TOP_Y = 34;
const TICKS = [-0.1, 0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6];
/** 좁은 그림(560px 미만)은 눈금 글이 붙지 않게 하한선(0)부터 0.2%p마다만 둔다. */
const NARROW_TICKS = [0, 0.2, 0.4, 0.6];

function Bars({ width, view }: { readonly width: number; readonly view: FloorSpreadView }) {
  const x = linearScale([plotNumber(view.minPp), plotNumber(view.maxPp)], [8, width - 8]);
  const most = Math.max(1, ...view.bins.map((bin) => bin.count));
  const y = linearScale([0, most], [BASE_Y, TOP_Y]);
  const step = (x.toPixel(0.02) - x.toPixel(0)) * 0.86;
  const floorX = x.toPixel(0);
  const ticks = width < 560 ? NARROW_TICKS : TICKS;
  return (
    <g>
      <rect
        x={8}
        y={TOP_Y - 6}
        width={Math.max(0, floorX - 8)}
        height={BASE_Y - TOP_Y + 6}
        className='fill-danger-weak'
      />
      {/* 띠가 글보다 좁으면 글이 하한선 막대를 덮으므로 띠 색만 남긴다. */}
      {floorX - 8 >= 72 ? (
        <text x={12} y={TOP_Y + 8} className='fill-danger text-label'>
          하한미달
        </text>
      ) : null}
      {view.bins.map((bin) =>
        bin.count === 0 ? null : (
          <rect
            key={bin.fromPp}
            x={x.toPixel(plotNumber(bin.fromPp))}
            y={y.toPixel(bin.count)}
            width={step}
            height={BASE_Y - y.toPixel(bin.count)}
            className='fill-ink-2'
          />
        )
      )}
      <line x1={8} x2={width - 8} y1={BASE_Y} y2={BASE_Y} className='stroke-line' />
      <line
        x1={floorX}
        x2={floorX}
        y1={TOP_Y - 6}
        y2={BASE_Y}
        className='stroke-danger'
        strokeWidth={1.5}
      />
      {/* 범위 밖 내 점은 끝에 눌러 그리면 하한선 가까이 넣은 것처럼 읽히므로 그리지 않는다 — 위 `범위 밖` 줄이 센다. */}
      {view.marks
        .filter((mark) => {
          const gap = plotNumber(mark.gapPp);
          // 범위 밖 셈(`present-floor-spread`)과 같은 경계다 — 아래 끝은 안, 위 끝은 밖.
          return gap >= plotNumber(view.minPp) && gap < plotNumber(view.maxPp);
        })
        .map((mark) => {
          const markX = x.toPixel(plotNumber(mark.gapPp));
          return (
            <g key={mark.id}>
              <line
                x1={markX}
                x2={markX}
                y1={14}
                y2={BASE_Y}
                className='stroke-ink-3'
                strokeDasharray='2 2'
              />
              <circle
                cx={markX}
                cy={10}
                r={4}
                strokeWidth={1.5}
                className={mark.under ? 'fill-panel stroke-danger' : 'fill-panel stroke-ink-1'}
              />
            </g>
          );
        })}
      {ticks.map((tick) => (
        <text
          key={tick}
          x={x.toPixel(tick)}
          y={H - 4}
          // 양 끝 눈금 글은 가운데 맞춤이면 판 밖으로 잘리므로 안쪽으로 붙인다.
          textAnchor={tick === -0.1 ? 'start' : tick === 0.6 ? 'end' : 'middle'}
          className='fill-ink-3 text-label tabular-nums'
        >
          {tick === 0 ? '0' : `${tick > 0 ? '+' : '−'}${Math.abs(tick).toFixed(2)}`}
        </text>
      ))}
    </g>
  );
}

export function FloorSpreadPanel({ view }: { readonly view: FloorSpreadView }) {
  return (
    <section
      aria-labelledby='floor-spread-title'
      data-slot='floor-spread-panel'
      className='grid gap-3 rounded-panel bg-panel px-panel py-5 shadow-panel'
    >
      <div className='flex flex-wrap items-baseline justify-between gap-3'>
        <h2 id='floor-spread-title' className='text-label font-bold text-ink-1'>
          하한선 둘레 분포
        </h2>
        <span className='text-table text-ink-3'>
          {view.totalText} · {view.binText}
        </span>
      </div>
      <p className='min-h-5 text-table text-ink-3'>{view.outsideText ?? ''}</p>
      <PlotFrame height={H} label='명단 값이 하한선 둘레에 몇 곳씩 놓였는지 0.02%p 칸으로 센 막대'>
        {(width) => <Bars width={width} view={view} />}
      </PlotFrame>
      <div className='min-h-16'>
        <StatStrip items={view.stats} />
      </div>
    </section>
  );
}
