import { describe, expect, test } from 'bun:test';

import { rebidOf } from './rebid';

describe('재공고의 날짜 글', () => {
  test('날짜와 요일과 시각을 나눈다', () => {
    expect(rebidOf('9305', '2026-12-31T01:00:00Z', false)).toEqual({
      auctionId: '9305',
      day: '12월 31일',
      time: '목요일 10:00 개찰',
      waiting: false
    });
  });

  test('개찰 시각을 모르면 날짜 없이 그 공고만 남긴다', () => {
    expect(rebidOf('9305', null, false)).toEqual({
      auctionId: '9305',
      day: null,
      time: null,
      waiting: false
    });
  });
});
