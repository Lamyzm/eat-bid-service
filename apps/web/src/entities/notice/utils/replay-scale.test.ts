import { describe, expect, test } from 'bun:test';

import { fitsReplayScale } from './replay-scale';

describe('다시 보기의 눈금에 드는 공고', () => {
  test('하한율 80% 이상이고 예정가격이 기초금액의 96~104%면 든다', () => {
    expect(fitsReplayScale({ floorRate: 90, planned: 1.004 })).toBe(true);
    expect(fitsReplayScale({ floorRate: 80, planned: 0.96 })).toBe(true);
    expect(fitsReplayScale({ floorRate: 84.245, planned: 1.04 })).toBe(true);
  });

  test('하한율이 80%보다 낮거나 예정가격이 그 밖이면 들지 않는다', () => {
    expect(fitsReplayScale({ floorRate: 79.995, planned: 1 })).toBe(false);
    expect(fitsReplayScale({ floorRate: 90, planned: 0.9599 })).toBe(false);
    expect(fitsReplayScale({ floorRate: 90, planned: 1.0401 })).toBe(false);
  });
});
