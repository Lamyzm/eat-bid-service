/** @module 책임: 펼친 지난 낙찰 그림에서 값의 줄 아래에 서는 층 — 업체마다의 점, 달마다의 지역 낙찰 띠, 다른 내 사업장의 점 — 을 그린다. */
import { memo } from 'react';

import { cn } from '@/shared/lib/cn';

import { LOOKS } from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import { isLow } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import type { CrowdDot, CrowdSwarm } from '../utils/past-crowd';
import type { PastLine } from '../utils/past-lines';
import type { PastScale } from '../utils/past-scale';

export function Swarm({
  swarm,
  found
}: {
  readonly swarm: CrowdSwarm;
  readonly found: CrowdDot | null;
}) {
  return (
    <>
      {swarm.dots.map((dot) => (
        <SwarmDot
          key={dot.key}
          dot={dot}
          radius={swarm.radius}
          picked={found?.party === dot.party && found.index === dot.index}
        />
      ))}
      {swarm.beyond.map(({ key, x, y, text }) => (
        <text
          key={key}
          x={x}
          y={y}
          textAnchor='middle'
          paintOrder='stroke'
          strokeWidth={3}
          className='fill-ink-2 stroke-panel text-table font-semibold'
        >
          {text}
        </text>
      ))}
    </>
  );
}

/** 점이 수백 개라 짚은 점과 앞서 짚은 점 둘만 다시 그린다. */
const SwarmDot = memo(function SwarmDot({
  dot,
  radius,
  picked
}: {
  readonly dot: CrowdDot;
  readonly radius: number;
  readonly picked: boolean;
}) {
  return (
    <circle
      cx={dot.x}
      cy={dot.y}
      r={picked ? radius + 2.5 : radius}
      strokeWidth={picked ? 2 : 1.6}
      className={cn(
        picked
          ? 'fill-ink-1 stroke-panel'
          : dot.low
            ? 'fill-panel stroke-plot-crowd'
            : 'fill-plot-crowd'
      )}
    />
  );
});

export const RegionBands = memo(function RegionBands({
  rounds,
  line,
  column,
  scale
}: {
  readonly rounds: readonly Round[];
  readonly line: PastLine;
  readonly column: number;
  readonly scale: PastScale;
}) {
  return rounds.map((round, index) => {
    const band = line.bandOf?.(round) ?? null;
    if (band === null) return null;
    const top = scale.place(band.high, round);
    const middle = scale.place(band.middle, round);
    const bottom = scale.place(band.low, round);
    if (top === null || middle === null || bottom === null) return null;
    const left = (index + 0.06) * column;
    return (
      <g key={round.auctionId}>
        <rect
          x={left}
          y={top.y}
          width={column * 0.88}
          height={Math.max(2, bottom.y - top.y)}
          rx={6}
          opacity={0.6}
          className={line.look.fill}
        />
        <path
          d={`M${left} ${middle.y}h${column * 0.88}`}
          strokeWidth={2}
          className={line.look.stroke}
        />
      </g>
    );
  });
});

export const GroupDots = memo(function GroupDots({
  rounds,
  parties,
  column,
  scale
}: {
  readonly rounds: readonly Round[];
  readonly parties: readonly string[];
  readonly column: number;
  readonly scale: PastScale;
}) {
  return rounds.flatMap((round, index) => {
    const own = (round.points ?? []).filter(({ party }) => parties.includes(party));
    const step = Math.min(7, (column * 0.7) / Math.max(1, own.length));
    return own.map(({ rate }, order) => {
      const place = scale.place(rate, round);
      if (place === null || place.beyond !== null) return null;
      const low = isLow(rate, round.floor);
      return (
        <circle
          // 한 업체가 같은 공고에 두 번 넣을 수 있어 업체 번호로는 점을 가리지 못한다.
          key={`${round.auctionId}-${order}`}
          cx={(index + 0.5) * column + (order - (own.length - 1) / 2) * step}
          cy={place.y}
          r={4}
          strokeWidth={low ? 1.8 : 1}
          className={low ? cn('fill-panel', LOOKS.own.stroke) : cn(LOOKS.own.fill, 'stroke-panel')}
        />
      );
    });
  });
});
