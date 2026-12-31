/**
 * @module 책임: 접힌 칸의 누적 곡선 — 달마다 쌓은 내 낙찰과 eatbid 값의 낙찰, 끝에 선 두 총건수 — 과, 아직 견줄 것이 없을 때의 옅은 곡선을 그린다. 달을 짚으면 그달을 알리고
 * 누르면 그달을 고른 채 칸을 연다.
 */
import type { CSSProperties } from 'react';

import { shiftMonth } from '@/app/(workspace)/home/_utils/kst-text';
import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';
import { TilePick } from '@/shared/ui/expand-board/tile-pick';
import { FlowText } from '@/shared/ui/flow-number';
import { growsOnce } from '@/shared/ui/stay-grown';

import { pointByMouse } from '../utils/present-missed';
import {
  isLowPoint,
  markedSteps,
  riseDepth,
  riseLine,
  riseMost,
  riseText,
  upperSide,
  type RisePoint
} from '../utils/rise';
import './rise-chart.css';

const MINE = 'text-(--eb-tile-amber-sub)';
const EATBID = 'text-tile-ink';

export function RiseChart({
  points,
  pointed,
  onPoint,
  onPick
}: {
  readonly points: readonly RisePoint[];
  /** 짚은 달이다. */
  readonly pointed: string | null;
  readonly onPoint: (month: string | null) => void;
  readonly onPick: (month: string) => void;
}) {
  const most = riseMost(points);
  const last = points.length - 1;
  const pointedAt = points.findIndex(({ month }) => month === pointed);
  // 짚은 동안에는 그달의 숫자만 둔다. 옆 달의 숫자와 겹치지 않는다.
  const marked = pointedAt === -1 ? markedSteps(points) : [pointedAt];
  return (
    <div data-slot='rise'>
      <RiseLines points={points} most={most} />
      <ol aria-label='월별 누적 낙찰 건수' onPointerLeave={() => onPoint(null)}>
        {points.map((point, index) => (
          <li
            key={point.month}
            data-slot='rise-month'
            style={monthPlace(index, points.length)}
            onPointerMove={pointByMouse(point.isPickable ? point.month : null, onPoint)}
          >
            <span className='sr-only'>{riseText(point)}</span>
            {index === last || index === pointedAt ? <Dots point={point} most={most} /> : null}
            {index !== last && marked.includes(index) ? <Counts point={point} most={most} /> : null}
            {index === last ? <Totals point={point} most={most} /> : null}
            <MonthName month={point.month} isFirst={index === 0} />
            {point.isPickable ? <TilePick onPick={() => onPick(point.month)} /> : null}
          </li>
        ))}
      </ol>
    </div>
  );
}

const monthPlace = (index: number, length: number) =>
  ({ '--rise-at': (index + 1) / length, '--rise-months': length }) as CSSProperties;

const depthOf = (count: number, most: number) => `${riseDepth(count, most)}%`;

function MonthName({ month, isFirst }: { readonly month: string; readonly isFirst: boolean }) {
  return (
    <span aria-hidden data-slot='rise-name'>
      {Number(month.slice(5))}
      {isFirst ? '월' : null}
    </span>
  );
}

function RiseLines({
  points,
  most
}: {
  readonly points: readonly RisePoint[];
  readonly most: number;
}) {
  const mine = riseLine(
    points.map(({ won }) => won),
    most
  );
  const eatbid = riseLine(
    points.map(({ replayWon }) => replayWon),
    most
  );
  return (
    <svg
      aria-hidden
      data-slot='rise-lines'
      viewBox='0 0 100 100'
      preserveAspectRatio='none'
      {...growsOnce}
    >
      <path d={`M${eatbid}L100 100Z`} className='fill-tile-mark/30' />
      <path d={`M${mine}L100 100Z`} className='fill-(--eb-tile-amber-track)' />
      <path d={`M${eatbid}`} className='stroke-tile-mark' />
      <path d={`M${mine}`} className='stroke-tile-won' />
    </svg>
  );
}

interface AtPoint {
  readonly point: RisePoint;
  readonly most: number;
}

function Dots({ point: { won, replayWon }, most }: AtPoint) {
  return (
    <>
      <span
        aria-hidden
        data-slot='rise-dot'
        className='bg-tile-mark'
        style={{ top: depthOf(replayWon, most) }}
      />
      <span
        aria-hidden
        data-slot='rise-dot'
        className='bg-tile-won'
        style={{ top: depthOf(won, most) }}
      />
    </>
  );
}

function sidesOf(point: RisePoint) {
  const mine = { key: 'mine', count: point.won, className: MINE };
  const eatbid = { key: 'eatbid', count: point.replayWon, className: EATBID };
  return upperSide(point) === 'mine'
    ? ({ upper: mine, lower: eatbid } as const)
    : ({ upper: eatbid, lower: mine } as const);
}

function Counts({ point, most }: AtPoint) {
  const { upper, lower } = sidesOf(point);
  // 바닥에 붙은 달은 아래에 적을 자리가 없어 둘 다 위에 쌓는다.
  const isLow = isLowPoint(point, most);
  return (
    <>
      <span
        aria-hidden
        data-slot='rise-count'
        data-side={isLow ? 'stacked' : 'above'}
        className={upper.className}
        style={{ top: depthOf(upper.count, most) }}
      >
        {groupDigits(upper.count)}
      </span>
      <span
        aria-hidden
        data-slot='rise-count'
        data-side={isLow ? 'above' : 'below'}
        className={lower.className}
        style={{ top: depthOf(isLow ? upper.count : lower.count, most) }}
      >
        {groupDigits(lower.count)}
      </span>
    </>
  );
}

function Totals({ point, most }: AtPoint) {
  const { upper, lower } = sidesOf(point);
  const place = {
    '--rise-upper': depthOf(upper.count, most),
    '--rise-lower': depthOf(lower.count, most)
  } as CSSProperties;
  return (
    <span aria-hidden data-slot='rise-totals' style={place}>
      {[upper, lower].map(({ key, count, className }) => (
        <b key={key} className={cn(className)}>
          <FlowText>{groupDigits(count)}</FlowText>
        </b>
      ))}
    </span>
  );
}

/** 높이에는 뜻이 없다. 곡선이 하나라 어느 쪽이 많다고 말하지 않는다. */
const GHOST_HEIGHTS = [5, 12, 18, 27, 34, 45, 51, 60, 71, 79, 90, 100];

/** 곡선이 설 자리를 옅게 그린다. @param month 이번 달이다. 마지막 점이 이번 달이다. */
export function GhostRise({ month }: { readonly month: string }) {
  return (
    <div aria-hidden data-slot='rise' data-ghost>
      <svg data-slot='rise-lines' viewBox='0 0 100 100' preserveAspectRatio='none'>
        <path d={`M${riseLine(GHOST_HEIGHTS, 100)}L100 100Z`} className='fill-tile-track' />
      </svg>
      <ol>
        {GHOST_HEIGHTS.map((height, index) => (
          <li key={height} data-slot='rise-month' style={monthPlace(index, GHOST_HEIGHTS.length)}>
            <MonthName
              month={shiftMonth(month, index + 1 - GHOST_HEIGHTS.length)}
              isFirst={index === 0}
            />
          </li>
        ))}
      </ol>
    </div>
  );
}
