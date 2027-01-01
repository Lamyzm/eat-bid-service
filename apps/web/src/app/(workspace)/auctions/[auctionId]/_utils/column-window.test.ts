import { describe, expect, test } from 'bun:test';

import { startingLast } from './column-window';

describe('옆으로 넘기는 그림이 처음 보이는 자리', () => {
  test('고른 열이 최근 쪽에 있으면 최근 끝에서 시작한다', () => {
    expect(startingLast({ count: 24, fit: 6, active: 23 })).toBe(24);
    expect(startingLast({ count: 24, fit: 6, active: 18 })).toBe(24);
    expect(startingLast({ count: 5, fit: 5, active: 0 })).toBe(5);
  });

  test('고른 열이 가려지면 그 열이 가운데쯤 오게 시작한다', () => {
    expect(startingLast({ count: 24, fit: 6, active: 17 })).toBe(21);
    expect(startingLast({ count: 24, fit: 6, active: 10 })).toBe(14);
    expect(startingLast({ count: 24, fit: 6, active: 0 })).toBe(6);
  });
});
