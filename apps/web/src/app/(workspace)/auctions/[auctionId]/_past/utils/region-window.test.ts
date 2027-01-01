import { describe, expect, test } from 'bun:test';

import { regionWindow } from './region-window';

const TODAY = '2027-01-01';

describe('지난 낙찰 옆에 세울 지역 값의 기간', () => {
  test('개찰 시각을 모르거나 최근에 개찰한 공고는 오늘까지 두 해다', () => {
    const recent = { from: '2024-12-31', to: TODAY };
    expect(regionWindow(null, TODAY)).toEqual(recent);
    expect(regionWindow('2026-12-29T01:00:00Z', TODAY)).toEqual(recent);
    expect(regionWindow('2026-02-10T01:00:00Z', TODAY)).toEqual(recent);
  });

  test('오래된 공고는 개찰한 달의 앞 12달부터 두 해다', () => {
    expect(regionWindow('2024-05-20T01:00:00Z', TODAY)).toEqual({
      from: '2023-05-01',
      to: '2025-05-01'
    });
  });

  test('개찰한 달은 한국 날짜로 센다', () => {
    expect(regionWindow('2024-04-30T23:00:00Z', TODAY).from).toBe('2023-05-01');
  });
});
