import { describe, expect, test } from 'bun:test';

import {
  gapDigits,
  gapOf,
  gapPhrase,
  gapSigned,
  gapSize,
  rateDigits,
  rateOf,
  ratePercent
} from './rate';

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
    expect(gapSigned(gapOf(rateOf('89.0121'), rateOf('89.0125')))).toBe('0.001%p 미만');
    expect(gapSigned(gapOf(rateOf('89.0121'), rateOf('89.0121')))).toBe('0.000%p');
    expect(gapSigned(gapOf(rateOf('89.0129'), rateOf('88.9990')))).toBe('+0.013%p');
  });

  test('좁은 칸의 차이는 단위를 떼고, 다른 값이면 0 대신 0.001보다 작다고 적는다', () => {
    const floor = rateOf('88.9990');
    expect(gapDigits(gapOf(rateOf('89.0129'), floor))).toBe('+0.013');
    expect(gapDigits(gapOf(rateOf('88.9994'), floor))).toBe('<0.001');
    expect(gapDigits(gapOf(floor, floor))).toBe('0.000');
  });

  test('견준 값과의 차이를 문장으로 말한다', () => {
    const won = rateOf('89.0125');
    expect(gapPhrase('낙찰값', gapOf(rateOf('88.8129'), won))).toBe('낙찰값보다 0.200%p 낮은 값');
    expect(gapPhrase('하한', gapOf(won, rateOf('88.9990')))).toBe('하한보다 0.013%p 높은 값');
    expect(gapPhrase('낙찰값', gapOf(won, won))).toBe('낙찰값과 같은 값');
    expect(gapPhrase('낙찰값', gapOf(rateOf('89.0129'), won))).toBe('낙찰값과 차이 0.001%p 미만');
    expect(gapPhrase('다음 업체', gapOf(rateOf('89.0121'), won))).toBe(
      '다음 업체와 차이 0.001%p 미만'
    );
  });
});
