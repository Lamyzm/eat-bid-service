import { describe, expect, test } from 'bun:test';

import { isGreenish } from './screen-checks';

describe('계산된 색의 초록 판정', () => {
  test('Tailwind 초록·에메랄드·라임은 rgb와 oklch 둘 다 초록이다', () => {
    expect(isGreenish('rgb(22, 163, 74)')).toBe(true);
    expect(isGreenish('rgb(16, 185, 129)')).toBe(true);
    expect(isGreenish('rgb(132, 204, 22)')).toBe(true);
    expect(isGreenish('oklch(0.627 0.194 149.214)')).toBe(true);
    expect(isGreenish('oklch(0.696 0.17 162.48)')).toBe(true);
  });

  test('우리 회색·파랑·빨강·호박은 초록이 아니다', () => {
    for (const color of [
      'rgb(25, 31, 40)',
      'rgb(78, 89, 104)',
      'rgb(102, 113, 125)',
      'rgb(229, 232, 235)',
      'rgb(242, 244, 246)',
      'rgb(31, 111, 229)',
      'rgb(200, 32, 45)',
      'rgb(138, 83, 0)',
      'rgb(255, 255, 255)'
    ]) {
      expect(isGreenish(color)).toBe(false);
    }
  });

  test('투명도를 섞은 색의 color(srgb …) 꼴도 읽는다', () => {
    expect(isGreenish('color(srgb 0.086 0.639 0.29 / 0.5)')).toBe(true);
    expect(isGreenish('color(srgb 0.122 0.435 0.898 / 0.5)')).toBe(false);
    expect(isGreenish('color(srgb 0.086 0.639 0.29 / 0)')).toBe(false);
  });

  test('투명한 색과 색이 아닌 값(none·url)은 초록이 아니다', () => {
    expect(isGreenish('rgba(22, 163, 74, 0)')).toBe(false);
    expect(isGreenish('none')).toBe(false);
    expect(isGreenish('url("#g")')).toBe(false);
  });
});
