import { describe, expect, test } from 'bun:test';

import { figures } from '@/app/(workspace)/home/__fixtures__/home';
import { calendarMonth } from './calendar';

const day = (date: string) => ({ day: date, figures: figures({ entered: 1, aboveFloor: 1 }) });

describe('한 달 달력', () => {
  test('평일만 다섯 열로 놓고 개찰이 있는 주만 높게 그린다', () => {
    // 2026-11-01은 일요일이라 첫 줄은 11월 2일부터다.
    const month = calendarMonth('2026-11', [day('2026-11-23')]);
    expect(month.heads).toEqual(['월', '화', '수', '목', '금']);
    expect(month.weeks[0]?.days.map((entry) => entry?.date)).toEqual([2, 3, 4, 5, 6]);
    expect(month.weeks).toHaveLength(5);
    expect(month.weeks.map((week) => week.busy)).toEqual([false, false, false, true, false]);
    expect(month.weeks.at(-1)?.days.map((entry) => entry?.date ?? null)).toEqual([
      30,
      null,
      null,
      null,
      null
    ]);
  });

  test('주말에 개찰한 공고가 있는 달은 일곱 열로 넓혀 숨기지 않는다', () => {
    const month = calendarMonth('2026-11', [day('2026-11-28')]);
    expect(month.heads).toHaveLength(7);
    const listed = month.weeks.flatMap((week) => week.days).filter((entry) => entry?.figures);
    expect(listed.map((entry) => entry?.day)).toEqual(['2026-11-28']);
  });

  test('어느 달이든 달의 모든 평일이 한 번씩 놓인다', () => {
    for (const month of ['2026-02', '2026-08', '2027-01', '2028-02']) {
      const dates = calendarMonth(month, []).weeks.flatMap((week) =>
        week.days.flatMap((entry) => (entry === null ? [] : [entry.date]))
      );
      expect(dates).toEqual(dates.toSorted((left, right) => left - right));
      expect(new Set(dates).size).toBe(dates.length);
      expect(dates.length).toBeGreaterThanOrEqual(20);
    }
  });
});
