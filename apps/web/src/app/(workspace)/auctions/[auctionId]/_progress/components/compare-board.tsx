/** @module 책임: 이 학교의 지난 낙찰값 사이에 내가 넣은 값과 eatbid 값이 어디쯤인지를 한 줄 위의 점으로 그린다. 점의 정확한 값은 이름표와 위 표에 있다. */
'use client';

import { cn } from '@/shared/lib/cn';
import { formatCount, formatValuePercent } from '@/shared/lib/number-format';
import { TileLegend } from '@/shared/ui/expand-board/tile-face';

import { BoardPlot } from '@/app/(workspace)/auctions/[auctionId]/_components/board-plot';
import { PlotMark } from '@/app/(workspace)/auctions/[auctionId]/_components/plot-mark';
import { clipName } from '@/app/(workspace)/auctions/[auctionId]/_utils/label-width';
import { LOOKS, type PlotLook } from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import type { Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { comparePlot, type OwnMark } from '../utils/compare-plot';

/** 이름표가 옆 사업장의 값과 겹치지 않는 폭이다. */
const NAME_WIDTH = 90;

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
        <Legend look={LOOKS.won}>지난 낙찰값</Legend>
        {marks.length === 0 ? null : <Legend look={LOOKS.mine}>내가 넣은 값</Legend>}
        {eatbid === null ? null : <Legend look={eatbid.look}>{eatbid.name}</Legend>}
      </TileLegend>
    </section>
  );
}

/** 표지는 그림의 점과 같은 모양이다. 방식마다 네모와 세모도 있어 색 점으로는 다 말하지 못한다. */
function Legend({ look, children }: { readonly look: PlotLook; readonly children: string }) {
  return (
    <span className='inline-flex items-center gap-1.5'>
      <svg viewBox='0 0 16 16' aria-hidden className='size-3 shrink-0'>
        <PlotMark look={look} x={8} y={8} radius={6} />
      </svg>
      {children}
    </span>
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
            {clipName(name, NAME_WIDTH)}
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
