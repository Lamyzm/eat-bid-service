import { describe, expect, test } from 'bun:test';

import { sourceScope } from './first-reads';

describe('추천의 방식을 물을 구간', () => {
  test('이 공고의 달에서 두 해 앞 같은 달까지, 기준 사업장 한 곳만 묻는다', () => {
    expect(sourceScope('7', { openedAt: '2026-11-20T02:00:00Z' }, '2026-12-30T05:00:00Z')).toEqual({
      businessIds: ['7'],
      fromMonth: '2024-11',
      throughMonth: '2026-11'
    });
  });

  test('다음 달에 개찰할 공고나 개찰 시각을 모르는 공고는 이번 달까지만 묻는다', () => {
    const now = '2026-12-30T05:00:00Z';
    for (const openedAt of ['2027-01-04T02:00:00Z', null])
      expect(sourceScope('7', { openedAt }, now)).toMatchObject({
        fromMonth: '2024-12',
        throughMonth: '2026-12'
      });
  });

  test('달은 한국 시각으로 센다', () => {
    expect(
      sourceScope('7', { openedAt: '2026-11-30T16:00:00Z' }, '2026-12-30T05:00:00Z').throughMonth
    ).toBe('2026-12');
  });
});
