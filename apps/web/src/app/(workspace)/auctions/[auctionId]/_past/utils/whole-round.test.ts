import { describe, expect, test } from 'bun:test';

import { bidRateOf, rateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

import { rosterRound } from './whole-round';

const old = {
  auctionId: '1',
  openedAt: '2021-03-02T02:00:00Z',
  win: rateOf('88.4000'),
  floor: rateOf('88.0000'),
  spot: 0.1
};
const row = (party: string, rate: string, low = false) => ({
  party,
  name: `업체 ${party}`,
  rate: bidRateOf(rate, low)
});

describe('전체 기간에서 고른 공고', () => {
  test('오래된 공고의 낙찰 업체는 명단에서 찾고, 참여 수는 값을 모르는 업체까지 센다', () => {
    const picked = rosterRound(old, [], {
      rows: [row('a', '87.9000', true), row('b', '88.4000'), row('c', '89.0000')],
      entrants: 4
    });
    expect(picked.win).toEqual({ party: 'b', name: '업체 b', rate: old.win });
    expect(picked.bidderCount).toBe(4);
  });

  test('낙찰값을 낸 업체가 둘이면 어느 쪽인지 지어내지 않는다', () => {
    const picked = rosterRound(old, [], { rows: [row('a', '88.4000'), row('b', '88.4000')] });
    expect(picked.win.name).toBeNull();
    const sunk = rosterRound(old, [], {
      rows: [row('a', '88.4000', true), row('b', '88.4000')]
    });
    expect(sunk.win.name).toBe('업체 b');
  });

  test('명단이 오기 전에는 업체와 참여 수를 비운다', () => {
    const picked = rosterRound(old, []);
    expect(picked.win.name).toBeNull();
    expect(picked.bidderCount).toBeNull();
    expect(picked.points).toBeNull();
  });

  test('읽어 둔 2년 안의 공고면 명단을 기다리지 않고 아는 것을 쓴다', () => {
    const known = {
      auctionId: '1',
      win: { party: 'z', name: '예시푸드', rate: old.win },
      items: [],
      floorRate: '88',
      bidderCount: 12
    } as unknown as Round;
    const picked = rosterRound(old, [known]);
    expect(picked.win.name).toBe('예시푸드');
    expect(picked.bidderCount).toBe(12);
  });
});
