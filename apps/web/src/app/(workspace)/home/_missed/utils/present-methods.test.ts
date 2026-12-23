import type { MyValueMethodWinsV1Response } from '@eatbid/contracts/api/v1/me';
import { describe, expect, test } from 'bun:test';

import { homeResponse, replayFigures } from '@/app/(workspace)/home/__fixtures__/home';
import {
  countedFrom,
  methodRows,
  missedMonthBars,
  missedView,
  pairBars,
  pairDigits,
  shownFigures
} from './present-methods';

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

const methods = (['selected', 'k2', 'b0', 'v6'] as const).map((method, index) => ({
  method,
  figures: replayFigures({
    compared: 30 - index,
    won: 4,
    replayWon: 9 - index,
    replayWonMissed: 6 - index,
    amount: '183191234.00'
  }),
  months: []
}));

describe('놓쳤지만 eatbid면 낙찰 칸', () => {
  test('막대 높이는 가장 큰 달에 견주고 숫자는 응답 그대로다', () => {
    expect(missedMonthBars(wins).map(({ label, count, share }) => [label, count, share])).toEqual([
      ['10', 4, 1],
      ['11', 2, 0.5]
    ]);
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

  test('방식 숫자를 못 읽었으면 무엇을 골랐든 홈이 센 eatbid 추천의 숫자를 그 이름으로 낸다', () => {
    expect(shownFigures(wins, null, 'k2')).toEqual({
      method: 'selected',
      fromMonth: '2026-10',
      figures: wins.figures,
      months: wins.months
    });
    const response = { fromMonth: '2026-01', methods } as unknown as MyValueMethodWinsV1Response;
    expect(shownFigures(wins, response, 'k2')).toEqual({
      method: 'k2',
      fromMonth: '2026-01',
      figures: methods[1]!.figures,
      months: []
    });
  });

  test('짝 막대의 자릿수는 두 막대 가운데 가장 긴 숫자를 따른다', () => {
    const digits = [
      [3, 9],
      [3, 10],
      [100, 9]
    ].map(([won, replayWon]) =>
      pairDigits(pairBars([{ month: '2026-11', figures: replayFigures({ won, replayWon }) }]))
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

  test('어디서 셌는지는 첫 달과 고른 방식의 이름, 그 방식 값이 있던 공고 수로 말한다', () => {
    expect(countedFrom('2026-01', 'k2', replayFigures({ compared: 4951 }))).toEqual({
      full: '2026년 1월부터 내가 넣은 공고 중 eatbid K2 값이 있는 4,951건 기준이에요',
      short: '2026년 1월부터 내가 넣은 공고 4,951건 기준이에요'
    });
  });

  test('표의 첫 줄은 내가 넣은 값의 실제 결과이고 방식마다 견준 공고 수가 다르다', () => {
    const rows = methodRows({ methods } as unknown as MyValueMethodWinsV1Response);
    expect(rows.map((row) => [row.name, row.won, row.wonMissed, row.compared])).toEqual([
      ['내가 넣은 값', '4건', null, '30건'],
      ['eatbid 추천', '9건', '6건', '30건'],
      ['eatbid K2', '8건', '5건', '29건'],
      ['eatbid B0', '7건', '4건', '28건'],
      ['eatbid V6', '6건', '3건', '27건']
    ]);
    expect(rows[1]?.amount).toBe('1억 8,319만 원');
  });

  test('짝 막대 둘은 같은 눈금을 쓴다', () => {
    const [bar] = pairBars([
      { month: '2026-11', figures: replayFigures({ compared: 9, won: 2, replayWon: 8 }) }
    ]);
    expect(bar?.label).toBe('11월');
    expect(bar?.mine).toEqual({ count: 2, share: 0.25 });
    expect(bar?.method).toEqual({ count: 8, share: 1 });
  });
});
