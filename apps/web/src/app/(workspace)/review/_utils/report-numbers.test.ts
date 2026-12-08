import { describe, expect, test } from 'bun:test';

import { ratioOf } from './report-numbers';

describe('성적 비율 반올림', () => {
  test('소수 첫째까지 보통 반올림 하나로 낸다(절반이면 올림)', () => {
    expect(ratioOf(9, 16).percentText).toBe('56.3%');
    expect(ratioOf(102, 188).percentText).toBe('54.3%');
    expect(ratioOf(1, 102).percentText).toBe('1.0%');
    expect(ratioOf(0, 22).percentText).toBe('0.0%');
    expect(ratioOf(3, 3).percentText).toBe('100.0%');
  });

  test('분모가 0이면 비율을 내지 않는다', () => {
    expect(ratioOf(0, 0)).toEqual({ total: 0, part: 0, percentText: null });
  });
});
