import { describe, expect, test } from 'bun:test';

import { replayRouteOf } from './replay-route';

const NOTICE = {
  auctionId: '9301',
  // UTC로는 하루 전이다.
  openedAt: '2026-12-15T23:30:00Z',
  sido: { codeValueId: '9004', name: '경남' },
  baseAmount: '10000000.00',
  plannedAmount: '9950000.00',
  floorRate: '88.000'
};

describe('공고 상세의 다시 보기 주소', () => {
  test('개찰한 날(한국 시각)과 공고의 시도를 싣고 처음부터 재생한다', () => {
    expect(replayRouteOf(NOTICE)).toBe('/openings?day=2026-12-16&near=9004&auction=9301&play=1');
  });

  test('시도를 모르는 공고는 시도 없이 연다', () => {
    expect(replayRouteOf({ ...NOTICE, sido: null })).toBe(
      '/openings?day=2026-12-16&auction=9301&play=1'
    );
  });

  test('예정가격이나 하한율을 모르거나 눈금에 들지 않으면 주소가 없다', () => {
    expect(replayRouteOf({ ...NOTICE, plannedAmount: null })).toBeNull();
    expect(replayRouteOf({ ...NOTICE, floorRate: null })).toBeNull();
    expect(replayRouteOf({ ...NOTICE, floorRate: '60.000' })).toBeNull();
    expect(replayRouteOf({ ...NOTICE, plannedAmount: '9000000.00' })).toBeNull();
  });
});
