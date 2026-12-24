/** @module 책임: 지난 낙찰 그림의 층 — 눈금선, 고른 공고의 띠, 참여 업체의 옅은 점, 넣었으면 낙찰인 자리, 선과 점, 오른쪽 값표 — 을 그린다. */
import { cn } from '@/shared/lib/cn';

import { PlotMark } from '@/app/(workspace)/auctions/[auctionId]/_components/plot-mark';
import type { PastPlot } from '../utils/past-plot';

export function PastPlotLayers({
  plot,
  width,
  height,
  active,
  band
}: {
  readonly plot: PastPlot;
  readonly width: number;
  readonly height: number;
  readonly active: number;
  /** 고른 공고의 띠 색이다. 접힌 회색 칸은 흰 띠, 흰 판은 옅은 회색 띠다. */
  readonly band: 'fill-plot-focus' | 'fill-plot-picked';
}) {
  const { column, bar, columns } = plot;
  const focus = columns[active];
  return (
    <>
      {plot.ticks.map(({ value, y }) => (
        <path key={value} d={`M0 ${y}H${width}`} className='stroke-plot-grid' />
      ))}
      {focus === undefined ? null : (
        <rect
          x={focus.x - column / 2 + 1}
          y={0}
          width={Math.max(0, column - 2)}
          height={height}
          rx={10}
          className={band}
        />
      )}
      <path
        d={plot.crowd}
        className='fill-none stroke-plot-haze'
        strokeWidth={4}
        strokeLinecap='round'
      />
      {columns.map(({ round, x, room, floorY }) => (
        <g key={round.auctionId}>
          {room === null ? null : (
            <rect
              x={x - bar / 2}
              y={room.top}
              width={bar}
              height={room.height}
              rx={3}
              className='fill-plot-room'
            />
          )}
          {floorY === null ? null : (
            <path
              d={`M${x - bar / 2} ${floorY + 1}h${bar}`}
              className='stroke-plot-floor'
              strokeWidth={3}
              strokeLinecap='round'
            />
          )}
        </g>
      ))}
      {plot.lines.map(({ key, look, d, gap }) => (
        <path
          key={key}
          d={d}
          className={cn('fill-none', look.stroke)}
          strokeWidth={2.5}
          strokeLinecap='round'
          strokeDasharray={gap ? '1 7' : undefined}
        />
      ))}
      {plot.leads.map(({ key, look, d }) => (
        <path
          key={key}
          d={d}
          className={cn('fill-none', look.stroke)}
          strokeWidth={1.5}
          strokeDasharray='3 4'
        />
      ))}
      {plot.marks.map(({ key, look, x, y, low, beyond }) =>
        beyond === null ? (
          <PlotMark key={key} look={look} x={x} y={y} low={low} radius={plot.radius} />
        ) : (
          <path
            key={key}
            d={`M${x - 6} ${y}h12l-6 ${beyond === 'up' ? -9 : 9}z`}
            className={look.fill}
          />
        )
      )}
    </>
  );
}

export function PastAxis({ plot, x }: { readonly plot: PastPlot; readonly x: number }) {
  return plot.ticks.map(({ value, y }) => (
    <text
      key={value}
      x={x}
      y={y + 4.5}
      textAnchor='end'
      className='fill-tile-sub text-table font-medium tabular-nums'
    >
      {value.toFixed(1)}
    </text>
  ));
}

/** 고른 공고의 값을 그림 오른쪽에 숫자로 적는다. `named`가 아니면 이름을 뺀 값만 선다. */
export function PastTags({ plot, named }: { readonly plot: PastPlot; readonly named: boolean }) {
  return plot.tags.map(({ key, look, rate, name, from, at }) => (
    <g key={key}>
      <path d={`M0 ${from}L8 ${at}`} className={cn('fill-none', look.stroke)} strokeWidth={1.5} />
      <rect x={8} y={at - 10.5} width={56} height={21} rx={6} className={look.tag} />
      <text
        x={36}
        y={at + 4.5}
        textAnchor='middle'
        className={cn('text-table font-bold tabular-nums', look.tagText)}
      >
        {rate.at.toFixed(3)}
      </text>
      {named ? (
        <text x={70} y={at + 4.5} className='fill-tile-ink text-table font-semibold'>
          {name}
        </text>
      ) : null}
    </g>
  ));
}
