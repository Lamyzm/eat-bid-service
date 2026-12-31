import { describe, expect, test } from 'bun:test';

import { formatPercentPointDelta } from './number-format';
import { shownGap } from './value-gap';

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
