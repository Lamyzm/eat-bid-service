import { describe, expect, test } from 'bun:test';

import { FACETS, TODAY } from '@/app/(workspace)/work/__fixtures__/notices';
import { countOnDay, dueDays, faceDays } from './present-days';
import { dueHours } from './present-hours';

const OPEN = [
  { day: TODAY, count: 10 },
  { day: '2026-12-25', count: 1 },
  { day: '2026-12-28', count: 20 },
  { day: '2026-12-29', count: 3 },
  { day: '2026-12-30', count: 4 },
  { day: '2027-01-04', count: 2 }
];
const at = (picked: string | null) => ({ today: TODAY, picked });

describe('마감 막대(present-days·present-hours)', () => {
  test('마감하는 공고가 없는 날은 건너뛰고 날짜와 가까운 이름을 함께 적는다', () => {
    expect(
      dueDays(FACETS.closingDays, OPEN, at(null)).map(({ name, date, count }) => [
        name,
        date,
        count
      ])
    ).toEqual([
      ['오늘', '12월 24일', 10],
      ['내일', '12월 25일', 0],
      ['월요일', '12월 28일', 20],
      ['화요일', '12월 29일', 0]
    ]);
  });

  test('조건에 맞는 공고가 있는 마지막 날까지 세우고, 고른 날은 0건이어도 남긴다', () => {
    expect(dueDays(OPEN, OPEN, at(null)).at(-1)).toMatchObject({ day: '2027-01-04', count: 2 });
    expect(dueDays([], OPEN, at('2027-01-04')).at(-1)).toMatchObject({
      day: '2027-01-04',
      count: 0
    });
  });

  test('접힌 칸은 네 날을 세우고 보이는 날끼리만 견준다', () => {
    const far = [...FACETS.closingDays, { day: '2027-01-20', count: 1000 }];
    expect(
      faceDays(far, [...OPEN, { day: '2027-01-20', count: 1000 }], TODAY).map(({ date, ratio }) => [
        date,
        ratio
      ])
    ).toEqual([
      ['24일', 0.5],
      ['25일', 0],
      ['28일', 1],
      ['29일', 0]
    ]);
  });

  test('조건을 걸어 어느 날의 공고가 사라져도 접힌 칸의 날짜는 그대로다', () => {
    const days = (counts: typeof OPEN) => faceDays(counts, OPEN, TODAY).map(({ day }) => day);
    expect(days([])).toEqual(days(OPEN));
  });

  test('답에 없는 날은 0건이다', () => {
    expect([countOnDay(OPEN, '2026-12-28'), countOnDay(OPEN, '2026-12-26')]).toEqual([20, 0]);
  });

  test('마감하는 공고가 있는 시각과 고른 시각만 선다', () => {
    expect(dueHours(FACETS.closingHours, null)).toEqual([
      { hour: 10, count: 8, ratio: 1, picked: false }
    ]);
    expect(dueHours(FACETS.closingHours, 14).map(({ hour, picked }) => [hour, picked])).toEqual([
      [10, false],
      [14, true]
    ]);
  });
});
