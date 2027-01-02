import { describe, expect, test } from 'bun:test';

import { gapTextOf, subtractRates } from './gap';

describe('값의 차이', () => {
  test('자릿수가 다른 두 값도 정확히 뺀다', () => {
    expect(subtractRates('90.1', '89.0877')).toBe('1.0123');
    expect(subtractRates('88', '88.0005')).toBe('-0.0005');
  });

  test('서버가 준 차이는 다르지만 셋째 자리에 보이지 않으면 0으로 적지 않는다', () => {
    expect(gapTextOf('0.0123')).toBe('+0.012%p');
    expect(gapTextOf('0.0004')).toBe('0.001%p 미만');
    expect(gapTextOf('0.0000')).toBe('0.000%p');
  });
});
