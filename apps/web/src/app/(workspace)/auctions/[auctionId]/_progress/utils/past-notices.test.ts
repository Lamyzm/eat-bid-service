import { expect, test } from 'bun:test';

import { rateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

import { pastNotices } from './past-notices';

function round(auctionId: string, month: number, changes: Partial<Round> = {}): Round {
  return {
    auctionId,
    openedAt: `2026-${String(month).padStart(2, '0')}-24T01:00:00Z`,
    monthDay: `${month}월 24일`,
    month,
    items: ['육류'],
    floorRate: '90',
    cohort: '육류|90',
    baseAmount: '5680000',
    floor: rateOf('89.727'),
    win: { party: '1', name: '예시축산', rate: rateOf('89.876') },
    failed: false,
    bidderCount: 27,
    points: null,
    ...changes
  };
}

test('하한율이 다르거나 낙찰값을 모르는 공고는 이번 값과 견주지 않는다', () => {
  const rounds = [
    round('1', 9, { floorRate: '88' }),
    round('2', 10, { win: null }),
    round('3', 11)
  ];
  expect(pastNotices(rounds, '90').map(({ key }) => key)).toEqual(['3']);
});
