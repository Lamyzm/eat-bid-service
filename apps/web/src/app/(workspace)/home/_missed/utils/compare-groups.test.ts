import { describe, expect, test } from 'bun:test';

import { compareGroups } from './compare-groups';

describe('내 값과 eatbid 값의 낙찰을 겹쳐 본 세 묶음', () => {
  test('내 낙찰은 내 값만과 둘 다의 합이고, eatbid 값의 낙찰은 eatbid 값만과 둘 다의 합이다', () => {
    const figures = { won: 36, replayWon: 41, replayWonMissed: 27 };
    const count = Object.fromEntries(compareGroups(figures).map(({ key, count }) => [key, count]));
    expect(count).toEqual({ 'replay-only': 27, 'mine-only': 22, both: 14 });
    expect(count['mine-only']! + count['both']!).toBe(figures.won);
    expect(count['replay-only']! + count['both']!).toBe(figures.replayWon);
  });

  test('화면에 서는 이름과 차례는 하나다', () => {
    const groups = compareGroups({ won: 0, replayWon: 0, replayWonMissed: 0 });
    expect(groups.map(({ name }) => name)).toEqual([
      'eatbid 값만 낙찰',
      '내 값만 낙찰',
      '둘 다 낙찰'
    ]);
    expect(groups.every(({ count }) => count === 0)).toBe(true);
  });
});
