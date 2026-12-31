import { describe, expect, test } from 'bun:test';

import { exceedsTwice } from './long-tasks';

describe('누를 때 멈춤을 두 번 잰 값으로 가르기', () => {
  test('첫 열기만 무거운 칸은 다시 열어도 첫 회차가 넘어 위반이다', () => {
    expect(exceedsTwice([180, 0, 0], [170, 0, 0], 100)).toBe(true);
  });

  test('매번 무거운 칸은 위반이다', () => {
    expect(exceedsTwice([150, 140, 160], [155, 145, 150], 100)).toBe(true);
  });

  test('한 번만 튄 값은 위반이 아니다', () => {
    expect(exceedsTwice([0, 0, 107], [0, 0, 0], 100)).toBe(false);
  });

  test('두 번의 재기에서 서로 다른 회차가 튄 값은 위반이 아니다', () => {
    expect(exceedsTwice([107, 0, 0], [0, 0, 120], 100)).toBe(false);
  });

  test('한도와 같은 값은 넘은 것이 아니다', () => {
    expect(exceedsTwice([100, 100, 100], [100, 100, 100], 100)).toBe(false);
  });
});
