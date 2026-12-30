import { describe, expect, test } from 'bun:test';

import { monthPairs } from '@/entities/value-method/utils/month-pairs';

import { homeResponse, replayFigures } from '@/app/(workspace)/home/__fixtures__/home';
import { missedMonthBars, missedView, pairDigits } from './present-missed';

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

describe('놓쳤지만 eatbid면 낙찰 칸', () => {
  test('막대 높이는 가장 큰 달에 견주고 숫자는 응답 그대로다', () => {
    expect(missedMonthBars(wins).map(({ label, count, share }) => [label, count, share])).toEqual([
      ['10', 4, 1],
      ['11', 2, 0.5]
    ]);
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

  test('한 달 걸러 적을 때는 이번 달부터 거꾸로 세고, 둘만 적을 때는 가장 높은 달과 이번 달이 남는다', () => {
    const bars = (counts: readonly number[]) =>
      missedMonthBars({
        ...wins,
        months: counts.map((replayWonMissed, index) => ({
          month: `2026-${String(index + 1).padStart(2, '0')}`,
          figures: replayFigures({ replayWonMissed })
        }))
      });
    const labels = (counts: readonly number[], kept: 'everyOther' | 'landmark') =>
      bars(counts)
        .filter((bar) => bar[kept])
        .map(({ label }) => label);
    expect(labels([1, 2, 3, 4, 5], 'everyOther')).toEqual(['1', '3', '5']);
    // 가장 높은 달은 빠질 차례여도 남고, 붙지 않게 양옆이 빠진다.
    expect(labels([1, 9, 3, 4, 5], 'everyOther')).toEqual(['2', '5']);
    expect(labels([1, 2, 3, 9, 5], 'everyOther')).toEqual(['1', '4']);
    expect(labels([9, 2, 3, 4, 5], 'landmark')).toEqual(['1', '5']);
    // 가장 높은 달이 이번 달과 두 달 안쪽이면 세 자리 수 둘이 붙는다.
    expect(labels([1, 2, 9, 4, 5], 'landmark')).toEqual(['3']);
    expect(labels([1, 2, 3, 4, 9], 'landmark')).toEqual(['5']);
  });

  test('낙찰 기록이 하나도 없는 해에도 막대 높이가 숫자가 된다', () => {
    const zero = { ...wins, months: [{ month: '2026-11', figures: replayFigures({}) }] };
    expect(missedMonthBars(zero)[0]?.share).toBe(0);
  });

  test('비교한 공고가 없는 달은 0건인 달과 나눈다', () => {
    const months = [
      { month: '2026-10', figures: replayFigures({}) },
      { month: '2026-11', figures: replayFigures({ compared: 3 }) }
    ];
    expect(missedMonthBars({ ...wins, months }).map(({ isCounted }) => isCounted)).toEqual([
      false,
      true
    ]);
  });

  test('넣은 공고가 없는 계정과, 넣었지만 견줄 eatbid 값이 없는 계정을 나눈다', () => {
    const never = [{ businessId: '1', linked: false, extensionConnectedAt: null }];
    expect(missedView(homeResponse({ businesses: never })).kind).toBe('no-entries');
    expect(missedView(homeResponse()).kind).toBe('no-values');
    expect(missedView(homeResponse({ businesses: [] })).kind).toBe('no-business');
    expect(missedView(homeResponse({ replayWins: wins })).kind).toBe('counted');
  });
});
