import { describe, expect, test } from 'bun:test';

import { monthPairs } from '@/entities/value-method/utils/month-pairs';

import { homeResponse, replayFigures } from '@/app/(workspace)/home/__fixtures__/home';
import { missedView, pairDigits, periodText } from './present-missed';

const wins = {
  kind: 'counted' as const,
  fromMonth: '2026-10',
  throughMonth: '2026-11',
  figures: replayFigures({ compared: 30, won: 4, replayWonMissed: 6 }),
  months: [
    { month: '2026-10', figures: replayFigures({ compared: 20, won: 3, replayWonMissed: 4 }) },
    { month: '2026-11', figures: replayFigures({ compared: 10, won: 1, replayWonMissed: 2 }) }
  ]
};

describe('eatbid 값이었다면 낙찰 칸', () => {
  test('숫자의 기준은 한 해와 고른 달이 다르고 견준 공고 수를 함께 말한다', () => {
    expect(periodText(null, wins.figures)).toBe('최근 1년, 내가 넣은 공고 30건 기준');
    expect(periodText('2026-10', wins.months[0]!.figures)).toBe(
      '2026년 10월, 내가 넣은 공고 20건 기준'
    );
  });

  test('자릿수는 두 막대 가운데 가장 긴 숫자를 따른다', () => {
    const digits = [
      [3, 9],
      [3, 10],
      [100, 9]
    ].map(([won = 0, replayWon = 0]) =>
      pairDigits(
        monthPairs([
          { month: '2026-11', figures: replayFigures({ compared: 200, won, replayWon }) }
        ])
      )
    );
    expect(digits).toEqual([1, 2, 3]);
    expect(pairDigits([])).toBe(1);
  });

  test('넣은 공고가 없는 계정과, 넣었지만 견줄 eatbid 값이 없는 계정을 나눈다', () => {
    const never = [{ businessId: '1', linked: false, extensionConnectedAt: null }];
    expect(missedView(homeResponse({ businesses: never })).kind).toBe('no-entries');
    expect(missedView(homeResponse()).kind).toBe('no-values');
    expect(missedView(homeResponse({ businesses: [] })).kind).toBe('no-business');
    expect(missedView(homeResponse({ replayWins: wins })).kind).toBe('counted');
  });
});
