/** @module 책임: 접은 칸의 점 그림을 그린다 — 낙찰값 선, 공고마다 하한부터 낙찰값까지의 막대, 내 값의 점, 가장 가까운 공고의 이름표, 날짜 축. */
import type { CSSProperties } from 'react';

import type { ClosestMark } from '../utils/present-near';
import {
  axisTicks,
  bandPath,
  dotPath,
  FACE_RANGE,
  plotFrame,
  type AxisUnit,
  type MarkKind,
  type PlotRow
} from '../utils/scatter';
import './near.css';

/** 뒤의 갈래가 앞의 점을 덮는다. 찾는 것은 가까운 공고와 낙찰이라 맨 앞에 선다. */
const LAYERS: readonly { readonly kind: MarkKind; readonly doubled: boolean }[] = [
  { kind: 'below-floor', doubled: true },
  { kind: 'above-floor', doubled: false },
  { kind: 'won', doubled: true },
  { kind: 'near', doubled: false }
];

/** 축 이름표 사이의 가장 좁은 간격(그림 폭의 몫)이다. 가장 좁은 칸(휴대폰)에서도 붙지 않는다. */
const TICK_GAP = 12;

export function NearPlot({
  rows,
  closest,
  unit
}: {
  readonly rows: readonly PlotRow[];
  readonly closest: ClosestMark | null;
  readonly unit: AxisUnit;
}) {
  const zero = plotFrame(rows.length, FACE_RANGE).y(0);
  return (
    <div
      className='relative h-full'
      style={{ '--count': Math.max(1, rows.length) } as CSSProperties}
    >
      <div data-slot='near-plot'>
        <svg aria-hidden viewBox='0 0 100 100' preserveAspectRatio='none'>
          <path data-mark='band' d={bandPath(rows, FACE_RANGE)} />
          <path data-mark='winning' d={`M0 ${zero}H100`} />
          {LAYERS.map(({ kind, doubled }) => {
            const path = dotPath(rows, FACE_RANGE, kind);
            return (
              <g key={kind} data-mark={kind}>
                <path d={path} />
                {doubled ? <path d={path} /> : null}
              </g>
            );
          })}
        </svg>
        {closest === null ? null : <ClosestLabel closest={closest} />}
      </div>
      <Axis rows={rows} unit={unit} />
    </div>
  );
}

/** 이름표는 그림 위쪽 빈 곳에 서고 세로선이 공고를 가리킨다. 오른쪽 끝의 공고는 이름표가 왼쪽으로 뻗는다. */
function ClosestLabel({ closest: { name, gap, x, y } }: { readonly closest: ClosestMark }) {
  const leftward = x > 50;
  return (
    <>
      <span aria-hidden data-slot='near-closest' style={{ left: `${x}%`, top: `${y}%` }} />
      <span
        aria-hidden
        className='absolute top-5 w-px bg-tile-ink'
        style={{ left: `${x}%`, height: `calc(${y}% - 1.25rem - (var(--dot) + 0.5rem) / 2)` }}
      />
      <p
        className='absolute top-0 flex max-w-1/2 gap-1.5 rounded-chip bg-(--tile-ground) px-1 text-label leading-tight font-bold whitespace-nowrap'
        style={leftward ? { right: `${100 - x}%` } : { left: `${x}%` }}
      >
        <span className='sr-only'>가장 가까운 공고</span>
        <span className='truncate'>{name}</span>
        <span className='tabular-nums'>{gap}</span>
      </p>
    </>
  );
}

function Axis({ rows, unit }: { readonly rows: readonly PlotRow[]; readonly unit: AxisUnit }) {
  return (
    <div
      aria-hidden
      className='absolute inset-x-0 bottom-0 h-4 text-table leading-4 font-medium text-tile-sub tabular-nums'
    >
      {axisTicks(rows, unit, TICK_GAP).map(({ key, label, x }) => (
        <span key={key} className='absolute whitespace-nowrap' style={{ left: `${x}%` }}>
          {label}
        </span>
      ))}
    </div>
  );
}
