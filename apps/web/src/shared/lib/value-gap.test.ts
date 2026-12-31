import { describe, expect, test } from 'bun:test';

import { formatPercentPointDelta } from './number-format';
import { gapBetween, shownGap, withoutSign } from './value-gap';

describe('화면에 적힌 두 값의 차이(value-gap)', () => {
  test('넷째 자리를 먼저 버리고 빼서, 보이는 두 숫자를 뺀 값과 같다', () => {
    // 90.123 − 90.111이다. 끝자리까지 빼면 0.0129라 0.013으로 보인다.
    expect(shownGap('90.1239', '90.1110')).toBe('0.012');
    // 88.032 − 88.305다. 끝자리까지 빼면 −0.2724라 −0.272로 보인다.
    expect(shownGap('88.0329', '88.3053')).toBe('-0.273');
  });

  test('자릿수가 달라도 자리를 맞춰 빼고, 큰 차이도 그대로 적는다', () => {
    expect(shownGap('90', '89.6855')).toBe('0.315');
    expect(shownGap('100.0009', '88.5')).toBe('11.500');
  });

  test('화면에 같은 글로 보이는 두 값의 차이는 0이고 부호가 없다', () => {
    expect(shownGap('89.6851', '89.6859')).toBe('0.000');
    expect(formatPercentPointDelta(shownGap('89.6851', '89.6859'))).toBe('0.000%p');
  });

  test('앞뒤를 바꾸면 부호만 바뀐다', () => {
    expect(shownGap('88.3053', '88.0329')).toBe('0.273');
    expect(formatPercentPointDelta(shownGap('88.0329', '88.3053'))).toBe('\u22120.273%p');
  });
});

describe('차이를 적는 글(gapBetween)', () => {
  test('차이에는 부호와 %p가 붙고, 같으면 부호가 없다', () => {
    expect(gapBetween('90.1234', '90.1111')).toBe('+0.012%p');
    expect(gapBetween('89.9', '90.21')).toBe('\u22120.310%p');
    expect(gapBetween('90.10', '90.1')).toBe('0.000%p');
  });

  test('적힌 글만 같고 다른 값이면 0으로 적지 않는다', () => {
    expect(gapBetween('90.1009', '90.1')).toBe('0.001%p 미만');
    expect(gapBetween('90.1', '90.1009')).toBe('0.001%p 미만');
    // 0.0002만 달라도 적힌 글이 90.101과 90.100이면 그 차이를 적는다.
    expect(gapBetween('90.1011', '90.1009')).toBe('+0.001%p');
  });

  test('높고 낮음을 글로 말하는 문장에는 부호를 뗀다', () => {
    expect(withoutSign(gapBetween('89.9', '90.21'))).toBe('0.310%p');
    expect(withoutSign(gapBetween('90.21', '89.9'))).toBe('0.310%p');
    expect(withoutSign(gapBetween('90.1009', '90.1'))).toBe('0.001%p 미만');
  });
});
