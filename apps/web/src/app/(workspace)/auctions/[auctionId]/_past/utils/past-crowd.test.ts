import { describe, expect, test } from 'bun:test';

import { rateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

import { crowdSwarm } from './past-crowd';
import { pastScale } from './past-scale';

const round = (id: string, points: readonly (readonly [party: string, rate: string])[]) =>
  ({
    auctionId: id,
    floorRate: '90',
    cohort: '90',
    floor: rateOf('89.100'),
    win: { party: '1', name: '다라유통', rate: rateOf('89.200') },
    points: points.map(([party, rate]) => ({ party, rate: rateOf(rate) }))
  }) as unknown as Round;

describe('공고 비교의 참여 업체 점', () => {
  test('한 업체가 같은 공고에 두 번 넣어도 점마다 다른 key를 갖는다', () => {
    const twice = [
      ['1', '89.200'],
      ['2', '89.300'],
      ['2', '89.400'],
      ['2', '89.400']
    ] as const;
    const rounds = [round('11', twice), round('12', twice)];
    const { dots } = crowdSwarm(rounds, 300, pastScale({ rounds, height: 300 }));
    expect(dots).toHaveLength(8);
    expect(new Set(dots.map(({ key }) => key)).size).toBe(8);
  });
});
