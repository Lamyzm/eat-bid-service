import { describe, expect, test } from 'bun:test';

import { dayAfterKey, dayInMonth, monthWeeks, openDaysOf } from './calendar';

const days = ['2026-10-30', '2026-11-02', '2026-11-03', '2026-11-10', '2026-11-24'];
const open = openDaysOf(days.map((day) => ({ day, count: 3 })));

describe('개찰일 달력', () => {
  test('어느 달이든 여섯 줄이고, 1일은 그 요일 칸에 선다', () => {
    const weeks = monthWeeks('2026-11');
    expect(weeks).toHaveLength(6);
    expect(weeks[0]?.[0]).toBe('2026-11-01');
    expect(weeks[4]?.slice(0, 3)).toEqual(['2026-11-29', '2026-11-30', null]);
    expect(monthWeeks('2026-02').flat().filter(Boolean)).toHaveLength(28);
  });

  test('화살표는 공고가 없는 날을 건너뛰고, 끝에서는 멈춘다', () => {
    expect(dayAfterKey('ArrowRight', '2026-11-03', open)).toBe('2026-11-10');
    expect(dayAfterKey('ArrowLeft', '2026-11-02', open)).toBe('2026-10-30');
    expect(dayAfterKey('ArrowDown', '2026-11-03', open)).toBe('2026-11-10');
    expect(dayAfterKey('ArrowDown', '2026-11-10', open)).toBe('2026-11-24');
    expect(dayAfterKey('ArrowRight', '2026-11-24', open)).toBeNull();
    expect(dayAfterKey('a', '2026-11-24', open)).toBeNull();
  });

  test('개찰은 있어도 고른 지역의 공고가 0건인 날은 건너뛰고, 그 달에서 먼저 설 날로 잡지 않는다', () => {
    const sparse = openDaysOf([
      { day: '2026-11-02', count: 0 },
      { day: '2026-11-03', count: 2 },
      { day: '2026-11-04', count: 0 },
      { day: '2026-12-01', count: 1 }
    ]);
    expect(dayAfterKey('ArrowRight', '2026-11-03', sparse)).toBe('2026-12-01');
    expect(dayAfterKey('ArrowLeft', '2026-11-03', sparse)).toBeNull();
    expect(dayInMonth('2026-11', sparse.days)).toBe('2026-11-03');
  });

  test('달을 넘기면 그 달에서 공고가 있는 첫날로 간다', () => {
    expect(dayAfterKey('PageUp', '2026-11-24', open)).toBe('2026-10-30');
    expect(dayAfterKey('PageDown', '2026-10-30', open)).toBe('2026-11-02');
    expect(dayInMonth('2026-09', days)).toBeNull();
  });
});
