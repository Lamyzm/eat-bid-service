/**
 * @module 책임: 지난 낙찰 그림에서 참여 업체의 점을 놓는다. 날짜순은 칸 안에 흩은 옅은 점 하나의 길이고, 공고 비교는 업체마다 점 하나라 짚어서 누구인지 읽는다. 축 밖의
 * 업체는 몇 곳인지 센다.
 */
import { isLow } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { swarm } from '@/app/(workspace)/auctions/[auctionId]/_utils/swarm';

import type { PastScale } from './past-scale';

export interface CrowdDot {
  /** 한 업체가 같은 공고에 두 번 넣을 수 있어 업체 번호로는 점을 가리지 못한다. */
  readonly key: string;
  readonly index: number;
  readonly party: string;
  readonly x: number;
  readonly y: number;
  readonly low: boolean;
}

export interface CrowdSwarm {
  readonly radius: number;
  readonly dots: readonly CrowdDot[];
  readonly beyond: readonly {
    readonly key: string;
    readonly x: number;
    readonly y: number;
    readonly text: string;
  }[];
}

/** 0 이상 1 미만의 흩어진 수다. 씨앗이 같으면 같은 수라 다시 그려도 점이 움직이지 않는다. */
function scatter(row: number, column: number): number {
  return Math.abs(Math.sin(row * 12.9898 + column * 78.233) * 43_758.5453) % 1;
}

export function crowdPath(rounds: readonly Round[], column: number, scale: PastScale): string {
  return rounds
    .flatMap((round, index) =>
      (round.points ?? []).flatMap(({ rate }, row) => {
        const place = scale.place(rate, round);
        if (place === null || place.beyond !== null) return [];
        const x = (index + 0.5 + (scatter(row, index) - 0.5) * 0.8) * column;
        return [`M${x.toFixed(1)} ${place.y.toFixed(1)}h.01`];
      })
    )
    .join('');
}

export function crowdSwarm(rounds: readonly Round[], column: number, scale: PastScale): CrowdSwarm {
  const radius = Math.max(3, Math.min(column / 34, scale.height > 420 ? 7 : 4.6));
  const dots: CrowdDot[] = [];
  const beyond: CrowdSwarm['beyond'][number][] = [];
  rounds.forEach((round, index) => {
    const x = (index + 0.5) * column;
    const placed = (round.points ?? []).flatMap(({ party, rate }) => {
      const place = scale.place(rate, round);
      return place === null ? [] : [{ party, ...place, low: isLow(rate, round.floor) }];
    });
    const inside = placed.filter((spot) => spot.beyond === null);
    const spots = swarm(
      inside.map(({ y }) => y),
      radius
    );
    // 점이 많아 칸을 넘으면 옆으로만 눌러 담는다. 높이는 값이라 건드리지 않는다.
    const reach = Math.max(1, ...spots.map(({ across }) => Math.abs(across))) / (column * 0.43);
    inside.forEach(({ party, y, low }, order) =>
      dots.push({
        key: `${round.auctionId}-${order}`,
        index,
        party,
        x: x + (spots[order]?.across ?? 0) / Math.max(1, reach),
        y,
        low
      })
    );
    const above = placed.filter((spot) => spot.beyond === 'up').length;
    const below = placed.filter((spot) => spot.beyond === 'down').length;
    if (above > 0) beyond.push({ key: `${round.auctionId}-up`, x, y: 13, text: `위로 ${above}곳` });
    if (below > 0)
      beyond.push({
        key: `${round.auctionId}-down`,
        x,
        y: scale.height - 4,
        text: `아래로 ${below}곳`
      });
  });
  return { radius, dots, beyond };
}
