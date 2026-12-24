import { describe, expect, test } from 'bun:test';

import { compareChips, openCompare } from './compare-chips';

describe('결과가 달라진 공고의 칩', () => {
  test('eatbid 값만, 내 값만, 둘 다 낙찰한 건수로 나눈다', () => {
    const chips = compareChips({ won: 27, replayWon: 31, replayWonMissed: 20 });
    expect(chips.map(({ count }) => count)).toEqual([20, 16, 11]);
  });

  test('고르지 않았으면 공고가 있는 첫 칩을, 골랐으면 비어 있어도 고른 칩을 연다', () => {
    const chips = compareChips({ won: 3, replayWon: 0, replayWonMissed: 0 });
    expect(openCompare(chips, null)).toBe('mine-only');
    expect(openCompare(chips, 'both')).toBe('both');
  });
});
