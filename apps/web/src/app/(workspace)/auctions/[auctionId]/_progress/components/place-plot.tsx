/** @module 책임: 지난 공고마다의 하한부터 낙찰값까지와 이번 값의 자리를 한 그림으로 그린다. 사업장을 바꾸면 세로선이 그 사업장의 값으로 옮겨 간다. */
'use client';

import type { CSSProperties } from 'react';

import { cn } from '@/shared/lib/cn';

import { BoardPlot } from '@/app/(workspace)/auctions/[auctionId]/_components/board-plot';
import {
  placePlot,
  type PlaceMark,
  type PlacePlotView,
  type PlaceRound,
  type PlaceRow
} from '../utils/place-plot';

const TEXT = 'fill-tile-ink text-table tabular-nums';

export function PlacePlot({
  rounds,
  marks,
  standingKey
}: {
  readonly rounds: readonly PlaceRound[];
  readonly marks: readonly PlaceMark[];
  readonly standingKey: string | null;
}) {
  return (
    <div data-slot='place-plot' style={{ '--rounds': rounds.length } as CSSProperties}>
      <BoardPlot label='지난 공고의 하한과 낙찰값, 이번 값'>
        {({ width, height }) => {
          const view = placePlot({ width, height, rounds, marks, standingKey });
          return view === null ? null : <Places view={view} width={width} />;
        }}
      </BoardPlot>
    </div>
  );
}

function Places({ view, width }: { readonly view: PlacePlotView; readonly width: number }) {
  const { left, top, foot, rowHeight, ticks, rows, nowY, others, standing } = view;
  return (
    <>
      {ticks.map(({ value, x }) => (
        <g key={value}>
          <path d={`M${x} ${top}V${foot}`} className='stroke-plot-beam' />
          <text x={x} y={foot + 17} textAnchor='middle' className={TEXT}>
            {value}%
          </text>
        </g>
      ))}
      {rows.length === 0 ? null : (
        <text x={width} y={14} textAnchor='end' className={TEXT}>
          낙찰 값
        </text>
      )}
      {rows.map((row) => (
        <RoundRow key={row.key} row={row} left={left} width={width} line={row.y + rowHeight / 2} />
      ))}
      <text y={nowY + 4.5} className={cn(TEXT, 'font-bold')}>
        이번
      </text>
      {others.map(({ key, x }) => (
        <circle
          key={key}
          cx={x}
          cy={nowY}
          r={5}
          className='fill-tile-ground stroke-tile-ink'
          strokeWidth={2}
        />
      ))}
      {standing === null ? null : (
        <g className={standing.isOffer ? 'text-(--eb-tile-blue-offer)' : 'text-tile-ink'}>
          <path d={`M${standing.x} ${top}V${nowY}`} stroke='currentColor' strokeWidth={2} />
          <circle cx={standing.x} cy={nowY} r={8} fill='currentColor' />
          <text
            x={standing.textX}
            y={14}
            textAnchor='middle'
            fill='currentColor'
            className='text-control font-bold tabular-nums'
          >
            {standing.text}
          </text>
        </g>
      )}
    </>
  );
}

function RoundRow({
  row: { name, y, floorX, winX, win },
  left,
  width,
  line
}: {
  readonly row: PlaceRow;
  readonly left: number;
  readonly width: number;
  readonly line: number;
}) {
  return (
    <>
      <path d={`M${left} ${line}H${width}`} className='stroke-plot-beam opacity-60' />
      <text y={y + 4.5} className={cn(TEXT, 'font-semibold')}>
        {name}
      </text>
      <rect
        x={floorX}
        y={y - 5}
        width={Math.max(3, winX - floorX)}
        height={10}
        className='fill-plot-won-weak'
      />
      <path d={`M${floorX} ${y - 8}v16`} className='stroke-plot-beam-dot' strokeWidth={2} />
      <circle cx={winX} cy={y} r={6} className='fill-plot-won stroke-tile-ink' strokeWidth={2} />
      <text
        x={width}
        y={y + 4.5}
        textAnchor='end'
        className='fill-(--eb-tile-blue-won) text-table font-bold tabular-nums'
      >
        {win}
      </text>
    </>
  );
}
