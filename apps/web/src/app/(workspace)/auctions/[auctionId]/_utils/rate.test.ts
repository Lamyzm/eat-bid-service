import { describe, expect, test } from 'bun:test';

import { cutRateOf, rateDigits, rateOf, ratePercent } from './rate';

describe('기초금액 대비 % 글자', () => {
  test('eatbid 추천은 셋째 자리에서 버리고, 개찰로 확정된 값은 반올림한다', () => {
    expect(ratePercent(cutRateOf('89.0128'))).toBe('89.012%');
    expect(ratePercent(rateOf('89.0128'))).toBe('89.013%');
  });

  test('버릴 자리가 없으면 두 표기가 같다', () => {
    expect(ratePercent(cutRateOf('87.710'))).toBe(ratePercent(rateOf('87.710')));
  });

  test('표에 쓰는 글자는 % 기호만 다르다', () => {
    expect(rateDigits(cutRateOf('87.7098'))).toBe('87.709');
    expect(rateDigits(rateOf('87.7098'))).toBe('87.710');
  });
});
