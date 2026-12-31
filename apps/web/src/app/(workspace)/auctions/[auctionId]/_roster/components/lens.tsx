/** @module 책임: 둥근 유리 안에 값이 가까운 업체들을 벌려 보이는 돋보기를 그린다. 자리는 넘겨받은 셈 그대로다. */
import { useId } from 'react';

import { cn } from '@/shared/lib/cn';

import { PlotMark } from '@/app/(workspace)/auctions/[auctionId]/_components/plot-mark';
import { ratePercent } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { tickTextY, type LensPlace, type LensView } from '../utils/lens';

const RIM = 7;

export function Lens({
  place,
  view,
  grow
}: {
  readonly place: LensPlace;
  readonly view: LensView;
  /** `grownLens`가 정한 비율이다. 테두리는 함께 두꺼워지지 않는다. */
  readonly grow: number;
}) {
  const clip = useId();
  const { cx, cy, radius } = place;
  return (
    <g transform={`scale(${grow})`}>
      <circle cx={cx} cy={cy} r={radius + RIM / grow} className='fill-plot-rim' />
      <circle cx={cx} cy={cy} r={radius} className='fill-panel' />
      <clipPath id={clip}>
        <circle cx={cx} cy={cy} r={radius} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        {view.floorX === null ? null : (
          <>
            <rect
              x={cx - radius}
              y={cy - radius}
              width={view.floorX - cx + radius}
              height={2 * radius}
              className='fill-plot-under'
            />
            {view.floorNamed ? (
              <text
                x={view.floorX - 8}
                y={cy - 10}
                textAnchor='end'
                className='fill-ink-3 text-table font-medium'
              >
                하한미달
              </text>
            ) : null}
          </>
        )}
        <path
          d={`M${cx - radius} ${cy}H${cx + radius}`}
          className='stroke-plot-grid'
          strokeWidth={3}
        />
        {view.ticks.map(({ x, value, named }) => (
          <g key={value}>
            <path d={`M${x} ${cy - 5}v10`} className='stroke-plot-axis' strokeWidth={2} />
            {named ? (
              <text
                x={x}
                y={tickTextY(place)}
                textAnchor='middle'
                className='fill-ink-3 text-table font-medium tabular-nums'
              >
                {value.toFixed(2)}
              </text>
            ) : null}
          </g>
        ))}
        {view.tags.map(({ spot, lead }) =>
          lead === null ? null : (
            <path
              key={spot.key}
              d={lead}
              className={spot.look.stroke}
              strokeWidth={1.5}
              fill='none'
            />
          )
        )}
        {view.dots.map(({ spot, x, radius: size }) => (
          <PlotMark key={spot.key} look={spot.look} x={x} y={cy} radius={size} />
        ))}
        {view.tags.map(({ spot, x, y }) => (
          <g
            key={spot.key}
            textAnchor='middle'
            // 이름표 위를 지나는 이음선이 글자를 자르지 않게 바탕색 테두리를 두른다.
            className='stroke-panel text-label font-bold'
            strokeWidth={4}
            strokeLinejoin='round'
            style={{ paintOrder: 'stroke' }}
          >
            <text x={x} y={y} className='fill-ink-1'>
              {spot.name}
            </text>
            <text x={x} y={y + 18} className={cn('tabular-nums', spot.look.ink)}>
              {ratePercent(spot.rate)}
            </text>
          </g>
        ))}
      </g>
    </g>
  );
}
