import { describe, expect, test } from 'bun:test';

import { gapOf, gapSize, rateDigits, rateOf, ratePercent } from './rate';

describe('기초금액 대비 % 글자', () => {
  test('누구의 값이든 셋째 자리에서 버리고, 표에 쓰는 글자는 % 기호만 다르다', () => {
    expect(ratePercent(rateOf('89.0128'))).toBe('89.012%');
    expect(rateDigits(rateOf('87.7098'))).toBe('87.709');
    expect(ratePercent(rateOf('87.71'))).toBe('87.710%');
  });

  test('차이의 글은 화면에 적힌 두 값을 빼고, 점의 자리는 끝자리까지 뺀다', () => {
    const gap = gapOf(rateOf('89.0129'), rateOf('88.9990'));
    expect(gap.text).toBe('0.013');
    expect(gapSize(gap)).toBe('0.013%p');
    expect(gap.at).toBe(0.0139);
  });

  test('적힌 글은 같지만 다른 값이면 차이를 0으로 적지 않는다', () => {
    expect(gapSize(gapOf(rateOf('89.0125'), rateOf('89.0121')))).toBe('0.001%p 미만');
    expect(gapSize(gapOf(rateOf('89.0121'), rateOf('89.0125')))).toBe('0.001%p 미만');
    expect(gapSize(gapOf(rateOf('89.0121'), rateOf('89.0121')))).toBe('0.000%p');
  });
});
