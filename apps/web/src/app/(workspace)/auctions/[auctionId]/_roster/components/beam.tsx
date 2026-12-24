/** @module 책임: 명단 전체의 점 띠를 파란 칸 위에 그린다. 낙찰은 호박, 내 사업장은 흰 점이고 하한은 세로선이다. 점이 명단으로 옮겨 간 펼친 칸에서는 떠난 자리를 빈 동그라미로 남긴다. */
import { cn } from '@/shared/lib/cn';
import { formatValuePercent } from '@/shared/lib/number-format';

import type { Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { BeamView } from '../utils/beam';
import type { SpotKind } from '../utils/spots';

const DOT = {
  won: 'fill-plot-won',
  mine: 'fill-tile-ink',
  own: 'fill-tile-ink',
  eatbid: 'fill-plot-k2',
  other: 'fill-plot-beam-dot'
} as const satisfies Record<SpotKind, string>;

/** 점이 떠난 자리다. */
const RING = {
  won: 'stroke-plot-won',
  mine: 'stroke-tile-ink',
  own: 'stroke-tile-ink',
  eatbid: 'stroke-plot-k2',
  other: 'stroke-plot-beam-dot'
} as const satisfies Record<SpotKind, string>;
const RING_WIDTH = 1.5;

const TEXT = 'fill-tile-ink text-table font-semibold tabular-nums';

export function Beam({
  view,
  y,
  floor,
  left = false
}: {
  readonly view: BeamView;
  readonly y: number;
  readonly floor: Rate | null;
  /** 점이 명단으로 옮겨 갔다. */
  readonly left?: boolean;
}) {
  return (
    <>
      <path
        d={`M${view.from} ${y}H${view.to}`}
        className='stroke-plot-beam'
        strokeWidth={3}
        strokeLinecap='round'
      />
      {view.floorX === null || floor === null ? null : (
        <>
          <path d={`M${view.floorX} ${y - 16}v32`} className='stroke-tile-ink' strokeWidth={2.5} />
          <text x={view.floorX} y={view.textY} className={TEXT}>
            하한 {formatValuePercent(floor.text)}
          </text>
        </>
      )}
      {view.ticks.map(({ value, x }) => (
        <text key={value} x={x} y={view.textY} textAnchor='middle' className={TEXT}>
          {value}%
        </text>
      ))}
      {view.beyond === 0 ? null : (
        <text x={view.to} y={y - 24} textAnchor='end' className={TEXT}>
          더 높은 값 {view.beyond}곳
        </text>
      )}
      {view.dots.map(({ spot, x, y: at, radius }) => (
        <circle
          key={spot.key}
          cx={x}
          cy={at}
          r={left ? radius - RING_WIDTH / 2 : radius}
          strokeWidth={left ? RING_WIDTH : undefined}
          data-flight={left ? undefined : spot.key}
          className={left ? cn('fill-none', RING[spot.kind]) : DOT[spot.kind]}
        />
      ))}
    </>
  );
}
