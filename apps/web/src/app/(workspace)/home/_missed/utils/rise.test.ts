import { describe, expect, test } from 'bun:test';

import { replayFigures } from '@/app/(workspace)/home/__fixtures__/home';
import {
  markedSteps,
  riseLine,
  riseMost,
  risePoints,
  riseText,
  untilText,
  upperSide
} from './rise';

const month = (month: string, compared: number, won: number, replayWon: number) => ({
  month,
  figures: { ...replayFigures({ compared, won }), replayWon }
});

/** 달마다 같은 수를 낙찰한 한 해다. */
const steady = (won: number, replayWon: number) =>
  risePoints(
    Array.from({ length: 12 }, (_, index) =>
      month(`2026-${String(index + 1).padStart(2, '0')}`, 40, won, replayWon)
    )
  );

describe('쌓은 낙찰 건수', () => {
  test('마지막 점은 모든 달을 더한 수이고, 비교한 공고가 없는 달은 앞의 수에 머문다', () => {
    const points = risePoints([
      month('2026-10', 20, 3, 7),
      month('2026-11', 0, 0, 0),
      month('2026-12', 10, 1, 3)
    ]);
    expect(points.map(({ won, replayWon, compared }) => [won, replayWon, compared])).toEqual([
      [3, 7, 20],
      [3, 7, 20],
      [4, 10, 30]
    ]);
    expect(points.map(({ isPickable }) => isPickable)).toEqual([true, false, true]);
    expect(riseMost(points)).toBe(10);
  });

  test('숫자는 석 달마다 적고 총건수 옆의 달은 비운다', () => {
    expect(markedSteps(steady(3, 4))).toEqual([2, 5, 8]);
    expect(markedSteps(steady(3, 4).slice(0, 10))).toEqual([2, 5]);
  });

  test('바닥에 붙은 달에는 숫자를 적지 않는다', () => {
    expect(markedSteps(steady(0, 4))).toEqual([]);
    expect(markedSteps([])).toEqual([]);
    expect(riseMost(steady(0, 0))).toBe(1);
  });

  test('선은 왼쪽 아래에서 시작해 가장 많은 수에서 위끝에 닿는다', () => {
    expect(riseLine([1, 2, 4], 4)).toBe('0 100L33.33 75.00L66.67 50.00L100.00 0.00');
  });

  test('많은 쪽이 위에 서고, 두 수가 같으면 eatbid 값이 위다', () => {
    expect(
      [steady(5, 4), steady(4, 5), steady(4, 4)].map((points) => upperSide(points[0]!))
    ).toEqual(['mine', 'eatbid', 'eatbid']);
  });

  test('짚은 달의 글은 그달까지 쌓은 수라고 말한다', () => {
    const [, , march] = steady(3, 4);
    if (march === undefined) throw new Error('석 달이 없다');
    expect(untilText(march)).toBe('3월까지, 비교한 공고 120건 기준');
    expect(riseText(march)).toBe('3월까지 내 낙찰 9건, eatbid 값이었다면 12건');
  });
});
