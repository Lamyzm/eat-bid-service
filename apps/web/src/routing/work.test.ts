import { describe, expect, test } from 'bun:test';

import { buildWorkRoute } from './work';

describe('넣을 공고로 가는 주소', () => {
  test('고른 것이 없으면 처음 목록이고, 사업장과 지역과 마감 날짜와 시각은 고른 것만 적는다', () => {
    expect(buildWorkRoute({})).toBe('/work');
    expect(buildWorkRoute({ areaIds: ['101', '102'] })).toBe('/work?area=101%2C102');
    expect(buildWorkRoute({ closing: { day: '2026-11-23' } })).toBe('/work?day=2026-11-23');
    expect(
      buildWorkRoute({ closing: { day: '2026-11-23', hour: 0 }, businessIds: ['12', '3'] })
    ).toBe('/work?biz=12%2C3&day=2026-11-23&hour=0');
  });
});
