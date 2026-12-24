/** @module 책임: 이 학교의 지난 낙찰값 사이에 내가 넣은 값과 eatbid 값이 어디쯤인지를 한 줄 위의 점으로 그린다. 점의 정확한 값은 이름표와 위 표에 있다. */
'use client';

import { cn } from '@/shared/lib/cn';
import { formatCount, formatValuePercent } from '@/shared/lib/number-format';
import { LegendMark, TileLegend } from '@/shared/ui/expand-board/tile-face';

import { BoardPlot } from '@/app/(workspace)/auctions/[auctionId]/_components/board-plot';
import { PlotMark } from '@/app/(workspace)/auctions/[auctionId]/_components/plot-mark';
import { LOOKS, type PlotLook } from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import type { Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { comparePlot, type OwnMark } from '../utils/compare-plot';

export interface EatbidMark {
  readonly name: string;
  readonly rate: Rate;
  readonly look: PlotLook;
}

export function CompareBoard({
  wins,
  marks,
  eatbid,
  standingId
}: {
  readonly wins: readonly Rate[];
  readonly marks: readonly OwnMark[];
  readonly eatbid: EatbidMark | null;
  readonly standingId: string | null;
}) {
  return (
    <section className='flex flex-1 flex-col px-2.5 pt-6'>
      {marks.length === 0 && eatbid === null ? null : (
        <h4 className='pb-2 text-control font-bold'>
          이 학교 지난 낙찰값 {formatCount(wins.length)}과 비교
        </h4>
      )}
      <div className='relative max-h-120 min-h-44 flex-1'>
        <div className='absolute inset-0 flex flex-col'>
          <BoardPlot label={`지난 낙찰값 ${wins.length}건과 내가 넣은 값`} minHeight={160}>
            {({ width, height }) => (
              <ComparePlot
                width={width}
                height={height}
                wins={wins}
                marks={marks}
                eatbid={eatbid}
                standingId={standingId}
              />
            )}
          </BoardPlot>
        </div>
      </div>
      <TileLegend>
        <LegendMark className={cn(LOOKS.won.swatch, 'rounded-full')}>지난 낙찰값</LegendMark>
        {marks.length === 0 ? null : (
          <LegendMark className={cn(LOOKS.mine.swatch, 'rounded-full')}>내가 넣은 값</LegendMark>
        )}
        {eatbid === null ? null : (
          <LegendMark
            className={cn(
              eatbid.look.swatch,
              eatbid.look.shape === 'diamond' ? 'rotate-45' : 'rounded-full'
            )}
          >
            {eatbid.name}
          </LegendMark>
        )}
      </TileLegend>
    </section>
  );
}

function ComparePlot({
  width,
  height,
  wins,
  marks,
  eatbid,
  standingId
}: {
  readonly width: number;
  readonly height: number;
  readonly wins: readonly Rate[];
  readonly marks: readonly OwnMark[];
  readonly eatbid: EatbidMark | null;
  readonly standingId: string | null;
}) {
  const plot = comparePlot({
    width,
    height,
    wins,
    marks,
    eatbid: eatbid?.rate ?? null,
    firstKey: standingId
  });
  const { axis, labelY, eatbidY, foot, dot } = plot;
  return (
    <>
      <path d={`M24 ${axis}H${width - 24}`} strokeWidth={3} className='stroke-line' />
      {plot.ticks.map(({ x, text }) => (
        <g key={text}>
          <path d={`M${x} ${foot}v6`} className='stroke-line-2' />
          <text
            x={x}
            y={foot + 22}
            textAnchor='middle'
            className='fill-ink-3 text-table font-medium tabular-nums'
          >
            {text}
          </text>
        </g>
      ))}
      {plot.wins.map(({ along, across }) => (
        <circle
          key={`${along}:${across}`}
          cx={along}
          cy={axis + across}
          r={dot}
          className='fill-plot-won'
        />
      ))}
      {plot.labels.map(({ key, name, rate, x, labelX, outside }) => (
        <g key={key} textAnchor='middle'>
          <path
            d={`M${x} ${axis - dot - 4}L${labelX} ${labelY + 6}`}
            strokeWidth={1.5}
            className='stroke-plot-mine'
          />
          <text x={labelX} y={labelY - 18} className='fill-ink-1 text-table font-medium'>
            {name.length > 6 ? `${name.slice(0, 6)}…` : name}
          </text>
          <text
            x={labelX}
            y={labelY}
            className='fill-plot-mine-ink text-label font-bold tabular-nums'
          >
            {outside === 'low' ? '◂ ' : ''}
            {formatValuePercent(rate.text)}
            {outside === 'high' ? ' ▸' : ''}
          </text>
        </g>
      ))}
      {plot.marks.map(({ key, x }) => (
        <PlotMark key={key} look={LOOKS.mine} x={x} y={axis} radius={dot + 2} />
      ))}
      {eatbid === null || plot.eatbidX === null ? null : (
        <EatbidPoint eatbid={eatbid} x={plot.eatbidX} y={eatbidY} width={width} />
      )}
    </>
  );
}

function EatbidPoint({
  eatbid: { name, rate, look },
  x,
  y,
  width
}: {
  readonly eatbid: EatbidMark;
  readonly x: number;
  readonly y: number;
  readonly width: number;
}) {
  const left = x > width - 170;
  return (
    <>
      <PlotMark look={look} x={x} y={y} radius={7} />
      <text
        x={left ? x - 14 : x + 14}
        y={y + 5}
        textAnchor={left ? 'end' : 'start'}
        className={cn('text-label font-bold tabular-nums', look.ink)}
      >
        {name} {formatValuePercent(rate.text)}
      </text>
    </>
  );
}
