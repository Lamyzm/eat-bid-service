import { describe, expect, test } from 'bun:test';

import { floorGapText, splitGapText } from './floor-gap';

describe('하한선과의 차이 글', () => {
  test('화면에 적힌 두 값을 뺀 차이를 적는다', () => {
    expect(floorGapText({ gapPp: '0.2004', shownGapPp: '0.201' })).toBe('+0.201%p');
    expect(floorGapText({ gapPp: '-0.1000', shownGapPp: '-0.100' })).toBe('−0.100%p');
  });

  test('적힌 글만 하한선과 같으면 0으로 적지 않는다', () => {
    // 하한 89.7450, 낙찰 89.7458이면 둘 다 89.745%로 보인다.
    expect(floorGapText({ gapPp: '0.0008', shownGapPp: '0.000' })).toBe('0.001%p 미만');
    expect(floorGapText({ gapPp: '0.0000', shownGapPp: '0.000' })).toBe('0.000%p');
  });

  test('값이나 하한선을 모르면 적지 않는다', () => {
    expect(floorGapText({ gapPp: null, shownGapPp: null })).toBeNull();
  });

  test('큰 숫자 칸에는 숫자와 단위를 나눠 놓는다', () => {
    expect(splitGapText('+0.200%p')).toEqual({ number: '+0.200', unit: '%p' });
    expect(splitGapText('0.001%p 미만')).toEqual({ number: '0.001', unit: '%p 미만' });
  });
});
