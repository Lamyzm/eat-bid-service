import { describe, expect, test } from 'bun:test';

import { spreadOf } from './present-spread';

describe('0.1%p 구간 분포', () => {
  test('구간이 적으면 칸마다 눈금을 두고 건수를 보인다', () => {
    const spread = spreadOf([89_210, 89_250, 89_430]);
    expect(spread.dense).toBe(false);
    expect(spread.bins.map((bin) => [bin.tick, bin.count])).toEqual([
      ['89.2', 2],
      ['89.3', 0],
      ['89.4', 1]
    ]);
  });

  test('구간이 스물넷을 넘으면 눈금을 정수 %에만 두고 건수를 감출 만큼 촘촘하다고 본다(#822)', () => {
    const spread = spreadOf([88_500, 99_000]);
    expect(spread.bins).toHaveLength(106);
    expect(spread.dense).toBe(true);
    expect(spread.bins.flatMap((bin) => (bin.tick === null ? [] : [bin.tick]))).toEqual([
      '89.0',
      '90.0',
      '91.0',
      '92.0',
      '93.0',
      '94.0',
      '95.0',
      '96.0',
      '97.0',
      '98.0',
      '99.0'
    ]);
    expect(spread.bins.at(-1)).toMatchObject({ range: '99.0~99.1', count: 1 });
  });

  test('공고가 없으면 구간도 없고 촘촘하지 않다', () => {
    expect(spreadOf([])).toEqual({ total: 0, bins: [], peak: 0, dense: false });
  });
});
