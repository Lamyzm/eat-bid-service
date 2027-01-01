import { describe, expect, test } from 'bun:test';

import type { MyValueMethodWinsV1Response } from '@eatbid/contracts/api/v1/me';

import { businessYearRows, businessesTitle } from './business-years';
import { basisText, monthOf, yearWinsOf, type YearWins } from './year-wins';

const figures = (compared: number, won: number, replayWon: number) => ({
  compared,
  won,
  replayWon
});
const yearOf = (...months: readonly (readonly [string, number, number, number])[]) =>
  ({
    figures: figures(
      ...([1, 2, 3].map((at) => months.reduce((sum, entry) => sum + Number(entry[at]), 0)) as [
        number,
        number,
        number
      ])
    ),
    months: months.map(([month, ...counted]) => ({ month, figures: figures(...counted) }))
  }) as unknown as YearWins;

const YEAR = yearOf(['2026-11', 9, 2, 5], ['2026-12', 0, 0, 0]);
const BUSINESSES = ['예시푸드', '예시유통', '예시축산'].map((name, index) => ({
  businessId: String(index + 1),
  name,
  supplierPartyId: null
}));

describe('기준 사업장의 최근 1년', () => {
  test('방식마다의 줄 가운데 `eatbid 추천`의 줄을 쓴다', () => {
    const response = {
      methods: [
        { method: 'k2', ...yearOf(['2026-11', 9, 2, 9]) },
        { method: 'selected', ...YEAR }
      ]
    } as unknown as MyValueMethodWinsV1Response;
    expect(yearWinsOf(response).figures.replayWon).toBe(5);
  });

  test('비교한 공고가 없는 달과 1년 밖의 달은 고르지 않은 것으로 읽는다', () => {
    expect(monthOf(YEAR, '2026-11')?.figures.won).toBe(2);
    expect(monthOf(YEAR, '2026-12')).toBeNull();
    expect(monthOf(YEAR, '2024-11')).toBeNull();
    expect(monthOf(YEAR, null)).toBeNull();
  });

  test('기준 글은 한 해면 건수만, 달을 보면 그달을 함께 말한다', () => {
    expect(basisText(null, 1497)).toBe('비교한 공고 1,497건 기준');
    expect(basisText('2026-11', 9)).toBe('2026년 11월, 비교한 공고 9건 기준');
  });
});

describe('사업장마다의 표', () => {
  const years = [YEAR, yearOf(['2026-11', 4, 3, 1], ['2026-12', 2, 0, 0]), yearOf()];

  test('같은 공고에서 센 두 낙찰 수의 차이를 적고, 비교한 공고가 없으면 0건이라 하지 않는다', () => {
    expect(
      businessYearRows(BUSINESSES, years, null).map(({ name, counted }) => [name, counted])
    ).toEqual([
      ['예시푸드', { compared: '9건', won: '2건', replayWon: '5건', gap: '+3건' }],
      ['예시유통', { compared: '6건', won: '3건', replayWon: '1건', gap: '−2건' }],
      ['예시축산', null]
    ]);
  });

  test('달을 고르면 그달의 수만 적는다', () => {
    expect(businessYearRows(BUSINESSES, years, '2026-12').map(({ counted }) => counted)).toEqual([
      null,
      { compared: '2건', won: '0건', replayWon: '0건', gap: '0건' },
      null
    ]);
    expect(businessesTitle('2026-12')).toBe('사업장마다 2026년 12월');
  });

  test('아직 받지 못한 사업장은 이름만 먼저 서고, 비교한 공고가 없는 것과 구분한다', () => {
    expect(
      businessYearRows(BUSINESSES, [YEAR, null, yearOf()], null).map(({ counted }) =>
        typeof counted === 'string' ? counted : counted === null
      )
    ).toEqual([false, 'waiting', true]);
  });
});
