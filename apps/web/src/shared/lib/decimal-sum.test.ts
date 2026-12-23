import { describe, expect, test } from 'bun:test';

import {
  compareDecimals,
  decimalDifference,
  decimalScale,
  scaledText,
  sumAtScale
} from './decimal-sum';

describe('소수 문자열 합계', () => {
  test('가장 긴 소수 자릿수에 맞춰 정확히 더하고 천 단위로 끊는다', () => {
    const values = ['32.7', '39.6', '19.3', '3.4'];
    const scale = decimalScale(values);
    expect(scale).toBe(1);
    // Number로 더하면 95.00000000000001이 된다.
    expect(scaledText(sumAtScale(values, scale), scale)).toBe('95.0');
    expect(scaledText(sumAtScale(['1234.5', '0.25'], 2), 2)).toBe('1,234.75');
  });

  test('정수만 있으면 소수점 없이 쓰고 0보다 작은 소수도 앞자리 0을 붙인다', () => {
    expect(scaledText(sumAtScale(['634', '681', '450', '73'], 0), 0)).toBe('1,838');
    expect(scaledText(sumAtScale(['0.05'], 2), 2)).toBe('0.05');
  });
});

describe('소수 문자열 견주기', () => {
  test('차이는 긴 쪽 자릿수로 내고 작은 쪽에서 빼면 음수다', () => {
    // Number로 빼면 0.19100000000000250이 된다.
    expect(decimalDifference('89.6010', '89.41')).toBe('0.1910');
    expect(decimalDifference('89.41', '89.6010')).toBe('-0.1910');
    expect(decimalDifference('90', '90.0')).toBe('0.0');
  });

  test('크기는 글자 차례가 아니라 값 차례다', () => {
    expect(['100.1', '90.25', '90.3', '9.99'].toSorted(compareDecimals)).toEqual([
      '9.99',
      '90.25',
      '90.3',
      '100.1'
    ]);
    expect(compareDecimals('90', '90.0000')).toBe(0);
  });
});
