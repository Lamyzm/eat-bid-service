import { describe, expect, test } from 'bun:test';

import type { AnalysisDistributionV1Response } from '@/api/analysis';

import { barAt, presentMarket } from './bars';

const response = {
  bins: [
    { from: { value: '89.9' }, comparisonCount: 1 },
    { from: { value: '90.0' }, comparisonCount: 4 },
    { from: { value: '90.1' }, comparisonCount: 3 },
    { from: { value: '90.3' }, comparisonCount: 2 }
  ],
  meta: { comparisonTotal: 10 },
  comparisonSummary: null
} as unknown as AnalysisDistributionV1Response;

describe('지역 분포의 막대', () => {
  test('접힌 칸은 이웃한 0.1%p 둘을 합치고 펼친 칸은 그대로 세운다', () => {
    const { barsOf } = presentMarket(response);
    expect(barsOf(90, 2).map(({ count }) => count)).toEqual([7, 2]);
    expect(barsOf(90, 4, 1).map(({ count }) => count)).toEqual([4, 3, 0, 2]);
  });

  test('막대 경계의 값은 오른쪽 막대에 든다', () => {
    const bars = presentMarket(response).barsOf(88.2, 18);
    const index = barAt(bars, 90);
    expect(bars[index]).toEqual({ from: 90, to: 90.2, count: 7 });
    expect(barAt(bars, 90.2)).toBe(index + 1);
  });

  test('축 밖의 값과 모르는 값은 어느 막대도 아니다', () => {
    const bars = presentMarket(response).barsOf(90, 2);
    expect(barAt(bars, 89.9)).toBe(-1);
    expect(barAt(bars, 90.4)).toBe(-1);
    expect(barAt(bars, null)).toBe(-1);
  });
});
