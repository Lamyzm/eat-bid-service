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
  });

  test('차이는 화면에 적힌 두 값을 뺀 것이고, 적힌 글만 같고 다른 값이면 0으로 적지 않는다', () => {
    // 끝자리까지 빼면 0.0129라 0.013으로 보인다.
    expect(gapBetween('90.1239', '90.1110')).toBe('+0.012%p');
    expect(gapBetween('90.1009', '90.1')).toBe('0.001%p 미만');
    // 0.0002만 달라도 적힌 글이 90.101과 90.100이면 그 차이를 적는다.
    expect(gapBetween('90.1011', '90.1009')).toBe('+0.001%p');
  });
});
