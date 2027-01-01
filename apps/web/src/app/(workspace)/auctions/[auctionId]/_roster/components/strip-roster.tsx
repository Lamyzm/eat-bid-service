/** @module 책임: 접힌 명단 그림을 그린다. 위 띠에는 명단 전체의 점이 서고, 아래 띠는 하한과 낙찰값과 내 값이나 추천이 모인 구간을 늘려 이름표를 붙인다. 자리 셈은 `stripBeam`이 맡는다. */
'use client';

import { cn } from '@/shared/lib/cn';

import { PlotMark } from '@/app/(workspace)/auctions/[auctionId]/_components/plot-mark';
import { LOOKS } from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import { stripBeam, type StripDot, type StripLens, type StripTag } from '../utils/strip-beam';
import type { SpotKind } from '../utils/spots';

const DOT_FILL = {
  other: 'fill-plot-beam-dot',
  own: 'fill-tile-ink',
  eatbid: 'fill-tile-ink',
  won: 'fill-plot-won',
  mine: 'fill-tile-ink'
} as const satisfies Record<SpotKind, string>;

const TAG_FILL = {
  floor: undefined,
  mine: undefined,
  won: 'fill-(--eb-tile-blue-won)',
  offer: 'fill-(--eb-tile-blue-offer)'
} as const satisfies Record<StripTag['key'], string | undefined>;

export function StripRoster({ width, height, ...input }: Parameters<typeof stripBeam>[0]) {
  const { y, dots, lens } = stripBeam({ width, height, ...input });
  return (
    <>
      <path d={`M0 ${y}H${width}`} className='stroke-plot-beam' strokeWidth={2} />
      {dots.map(({ key, kind, x, radius }) => (
        <circle key={key} data-flight={key} cx={x} cy={y} r={radius} className={DOT_FILL[kind]} />
      ))}
      {lens === null ? null : <Zoomed lens={lens} top={y} width={width} />}
    </>
  );
}

function Zoomed({
  lens,
  top,
  width
}: {
  readonly lens: StripLens;
  readonly top: number;
  readonly width: number;
}) {
  const { y, half, window, floorX, winning, dots, offer, tags } = lens;
  const right = window.x + window.width;
  return (
    <>
      <rect
        x={window.x}
        y={top - window.half}
        width={window.width}
        height={2 * window.half}
        rx={5}
        fill='none'
        className='stroke-tile-ink'
        strokeWidth={1.5}
      />
      <path
        d={`M${window.x} ${top + window.half}H${right}L${width} ${y - half}H0z`}
        className='fill-tile-ink opacity-10'
      />
      <rect
        y={y - half}
        width={width}
        height={2 * half}
        rx={7}
        className='fill-tile-ink opacity-10'
      />
      {winning === null ? null : (
        <rect
          x={winning.x}
          y={y - half}
          width={winning.width}
          height={2 * half}
          className='fill-plot-won-weak'
        />
      )}
      {floorX === null ? null : (
        <path
          d={`M${floorX} ${y - half - 2}v${2 * half + 4}`}
          className='stroke-tile-ink'
          strokeWidth={2.5}
        />
      )}
      {dots.map((dot) => (
        <ZoomedDot key={dot.key} dot={dot} y={y} />
      ))}
      {offer === null ? null : (
        <PlotMark look={LOOKS.eatbid} x={offer.x} y={y} radius={6.5} low={offer.low} />
      )}
      <g textAnchor='middle' className='fill-tile-ink text-label font-bold tabular-nums'>
        {tags.map(({ key, text, x, y: line }) => (
          <text key={key} x={x} y={line} className={TAG_FILL[key]}>
            {text}
          </text>
        ))}
      </g>
    </>
  );
}

function ZoomedDot({
  dot: { kind, x, radius },
  y
}: {
  readonly dot: StripDot;
  readonly y: number;
}) {
  return (
    <circle
      cx={x}
      cy={y}
      r={radius}
      className={cn(DOT_FILL[kind], kind === 'won' && 'stroke-tile-ink')}
      strokeWidth={2}
    />
  );
}
