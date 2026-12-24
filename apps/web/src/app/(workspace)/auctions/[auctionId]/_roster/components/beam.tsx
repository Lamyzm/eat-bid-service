/** @module 책임: 명단 전체의 점 띠를 파란 칸 위에 그린다. 낙찰은 호박, 내 사업장은 흰 점이고 하한은 세로선이다. */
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

const TEXT = 'fill-tile-ink text-table font-semibold tabular-nums';

export function Beam({
  view,
  y,
  floor
}: {
  readonly view: BeamView;
  readonly y: number;
  readonly floor: Rate | null;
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
          <text x={view.floorX} y={y + 38} className={TEXT}>
            하한 {formatValuePercent(floor.text)}
          </text>
        </>
      )}
      {view.ticks.map(({ value, x }) => (
        <text key={value} x={x} y={y + 38} textAnchor='middle' className={TEXT}>
          {value}%
        </text>
      ))}
      {view.beyond === 0 ? null : (
        <text x={view.to} y={y - 24} textAnchor='end' className={TEXT}>
          위로 {view.beyond}곳
        </text>
      )}
      {view.dots.map(({ spot, x, y: at, radius }) => (
        <circle key={spot.key} cx={x} cy={at} r={radius} className={cn(DOT[spot.kind])} />
      ))}
    </>
  );
}
