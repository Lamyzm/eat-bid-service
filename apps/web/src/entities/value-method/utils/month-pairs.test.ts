import { describe, expect, test } from 'bun:test';

import { monthPairs, pairDigits, pairText } from './month-pairs';

const month = (name: string, compared: number, won: number, replayWon: number) => ({
  month: name,
  figures: { compared, won, replayWon }
});

describe('달마다의 두 낙찰 건수', () => {
  test('두 막대는 모든 달을 통틀어 가장 큰 막대를 같은 눈금으로 쓴다', () => {
    const [october, november] = monthPairs([month('2026-10', 9, 2, 8), month('2026-11', 5, 4, 1)]);
    expect(october).toEqual({
      month: '2026-10',
      label: '10월',
      counted: { compared: 9, actual: { count: 2, share: 0.25 }, replay: { count: 8, share: 1 } }
    });
    expect(november?.counted?.actual).toEqual({ count: 4, share: 0.5 });
  });

  test('비교한 공고가 없는 달은 0건이 아니라 자료가 없는 달이다', () => {
    const [none, zero] = monthPairs([month('2026-10', 0, 0, 0), month('2026-11', 3, 0, 0)]);
    expect(none?.counted).toBeNull();
    expect(zero?.counted?.actual).toEqual({ count: 0, share: 0 });
  });

  test('읽기 도구에는 달마다 두 건수를 읽어 주고, 비교한 공고가 없는 달은 없다고 말한다', () => {
    const pairs = monthPairs([month('2026-10', 0, 0, 0), month('2026-11', 3, 1, 2)]);
    expect(pairs.map(pairText)).toEqual([
      '10월 비교한 공고 없음',
      '11월 내 낙찰 1건, eatbid 값이었다면 2건'
    ]);
  });

  test('자릿수는 두 막대 가운데 가장 긴 숫자를 따른다', () => {
    const digits = [
      [3, 9],
      [3, 10],
      [100, 9]
    ].map(([won = 0, replayWon = 0]) =>
      pairDigits(monthPairs([month('2026-11', 200, won, replayWon)]))
    );
    expect(digits).toEqual([1, 2, 3]);
    expect(pairDigits([])).toBe(1);
  });
});
