import { describe, expect, test } from 'bun:test';

import { stripHeight } from './strip-height';

const height = (...input: Parameters<typeof stripHeight>) =>
  Number.parseFloat(stripHeight(...input));

describe('휴대폰의 파란 칸 높이', () => {
  test('사업장이 늘면 칸의 줄만큼 높아지고, 열 곳을 넘으면 더 높아지지 않는다', () => {
    expect(height(3, 'before')).toBeLessThan(height(5, 'before'));
    expect(height(8, 'before')).toBeLessThan(height(10, 'before'));
    expect(height(14, 'before')).toBe(height(10, 'before'));
  });

  test('개찰 전 한 곳은 사업장 칸 대신 단계가 서고, 명단이 나오면 한 곳도 칸이 선다', () => {
    expect(height(1, 'before')).toBeLessThan(height(2, 'before'));
    expect(height(1, 'opened')).toBeGreaterThan(height(0, 'opened'));
  });
});
