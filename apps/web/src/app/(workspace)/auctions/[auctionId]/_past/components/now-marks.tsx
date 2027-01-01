/** @module 책임: 지난 낙찰 그림의 `이번` 열 — 다른 사업장의 옅은 점, 고른 사업장이 넣은 값과 추천, 값표로 가는 줄 — 을 그린다. 열의 왼쪽 끝이 0이다. */
import { cn } from '@/shared/lib/cn';

import { PlotMark } from '@/app/(workspace)/auctions/[auctionId]/_components/plot-mark';
import { LOOKS } from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import type { NowColumn } from '../utils/now-column';
import type { PastScale } from '../utils/past-scale';

/** 넣은 값과 추천이 겹치지 않게 옆으로 벌리는 거리다. */
const ASIDE = 9;

export function NowMarks({
  now: { marks, others },
  scale,
  column,
  radius,
  led
}: {
  readonly now: NowColumn;
  readonly scale: PastScale;
  readonly column: number;
  readonly radius: number;
  /** 값표가 이 열의 값을 적고 있어 줄을 잇는다. */
  readonly led: boolean;
}) {
  const middle = column / 2;
  return (
    <>
      {others.map(({ businessId, kind, rate }) => {
        const place = scale.placeNow(rate);
        return place === null || place.beyond !== null ? null : (
          <circle
            key={businessId}
            cx={middle}
            cy={place.y}
            r={4}
            className={cn(LOOKS[kind].fill, 'opacity-40')}
          />
        );
      })}
      {marks.map(({ key, look, rate }, order) => {
        const place = scale.placeNow(rate);
        if (place === null) return null;
        const x = middle + (order - (marks.length - 1) / 2) * 2 * ASIDE;
        return (
          <g key={key}>
            {led ? (
              <path
                d={`M${x + radius + 3} ${place.y}H${column}`}
                className={cn('fill-none', look.stroke)}
                strokeWidth={1.5}
                strokeDasharray='3 4'
              />
            ) : null}
            {place.beyond === null ? (
              <PlotMark look={look} x={x} y={place.y} radius={radius} />
            ) : (
              <path
                d={`M${x - 6} ${place.y}h12l-6 ${place.beyond === 'up' ? -9 : 9}z`}
                className={look.fill}
              />
            )}
          </g>
        );
      })}
    </>
  );
}
