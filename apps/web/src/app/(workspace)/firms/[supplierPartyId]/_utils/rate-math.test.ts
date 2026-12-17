import { describe, expect, test } from 'bun:test';

import { compareRate, rateDifference, rateNumber } from './rate-math';

describe('기초금액 대비 % 차이', () => {
  test('소수 넷까지 정확히 뺀다', () => {
    expect(rateDifference('88.0310', '87.3690')).toBe('0.6620');
    expect(rateDifference('88.032', '88.305')).toBe('-0.2730');
    expect(rateDifference('88', '88.0000')).toBe('0.0000');
  });

  test('크기를 견주고 그림 좌표 근삿값을 낸다', () => {
    expect(compareRate('87.9', '88.0')).toBe(-1);
    expect(compareRate('88.0', '88')).toBe(0);
    expect(rateNumber('88.0315')).toBeCloseTo(88.0315, 6);
  });
});
