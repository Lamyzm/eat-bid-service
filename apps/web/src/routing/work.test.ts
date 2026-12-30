import { describe, expect, test } from 'bun:test';

import { buildWorkRoute } from './work';

describe('넣을 공고로 가는 주소', () => {
  test('고른 것이 없으면 처음 목록이고, 지역과 품목과 마감 날짜는 고른 것만 적는다', () => {
    expect(buildWorkRoute({})).toBe('/work');
    expect(buildWorkRoute({ areaIds: ['101', '102'] })).toBe('/work?area=101%2C102');
    expect(buildWorkRoute({ day: '2026-11-23' })).toBe('/work?day=2026-11-23');
  });
});
