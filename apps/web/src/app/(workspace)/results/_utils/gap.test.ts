import { describe, expect, test } from 'bun:test';

import { gapBetween, subtractRates } from './gap';

describe('값의 차이', () => {
  test('자릿수가 다른 두 값도 정확히 뺀다', () => {
    expect(subtractRates('90.1', '89.0877')).toBe('1.0123');
    expect(subtractRates('88', '88.0005')).toBe('-0.0005');
  });

  test('차이에는 부호와 %p가 붙고, 같으면 부호가 없다', () => {
    expect(gapBetween('90.1234', '90.1111')).toBe('+0.012%p');
    expect(gapBetween('89.9', '90.21')).toBe('\u22120.310%p');
    expect(gapBetween('90.10', '90.1')).toBe('0.000%p');
    expect(gapBetween('90.1002', '90.1')).toBe('0.001%p 미만');
  });
});
