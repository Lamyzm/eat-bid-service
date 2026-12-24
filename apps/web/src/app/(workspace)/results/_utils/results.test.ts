import { describe, expect, test } from 'bun:test';

import { othersCount, othersNote, resultParts } from './results';

const counts = {
  entered: 402,
  won: 27,
  aboveFloor: 309,
  belowFloor: 58,
  failed: 4,
  unknown: 3,
  rosterPending: 1
};
const judgedOnly = { ...counts, entered: 394, failed: 0, unknown: 0, rosterPending: 0 };

describe('넣은 공고를 이루는 결과 갈래', () => {
  test('갈래의 건수를 더하면 넣은 공고 수이고 몫을 더하면 1이다', () => {
    const parts = resultParts(counts);
    expect(parts.reduce((sum, { count }) => sum + count, 0)).toBe(402);
    expect(parts.reduce((sum, { share }) => sum + share, 0)).toBeCloseTo(1);
    expect(parts.map(({ name }) => name)).toEqual([
      '낙찰',
      '하한 위',
      '하한미달',
      '명단 나오기 전',
      '유찰',
      '결과 모름'
    ]);
  });

  test('0건인 유찰·결과 모름·명단 나오기 전은 싣지 않고, 낙찰은 0건이어도 싣는다', () => {
    expect(resultParts({ ...judgedOnly, won: 0 }).map(({ name }) => name)).toEqual([
      '낙찰',
      '하한 위',
      '하한미달'
    ]);
  });

  test('표의 그 외는 세 갈래의 합이고, 한 줄에라도 있는 갈래만 이름을 말한다', () => {
    expect(othersCount(counts)).toBe(8);
    expect(othersNote([judgedOnly])).toBeNull();
    expect(othersNote([judgedOnly, { ...judgedOnly, failed: 2 }])).toBe(
      '‘그 외’에는 유찰 공고가 들어가요'
    );
    expect(othersNote([counts])).toBe(
      '‘그 외’에는 명단 나오기 전, 유찰, 결과 모름 공고가 들어가요'
    );
  });
});
