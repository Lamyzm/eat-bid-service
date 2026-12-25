import { describe, expect, test } from 'bun:test';

import { countIn, homeSido, shownSido, type DayCounts } from './area-rules';
import { dayToOpen, latestReadyDay, neighborDay, type OpeningDate } from './opening-dates';

const [GN, BS] = ['9048', '9026'];
const counts = (...pairs: readonly (readonly [string | null, number])[]) =>
  pairs.map(([sidoCodeValueId, count]) => ({ sidoCodeValueId, count }));
const date = (day: string, total: number, awardedCount: number, bySido = counts([GN, total])) =>
  ({ day, total, awardedCount, bySido }) satisfies OpeningDate;

const TODAY = '2026-11-25';
const PAST = [date('2026-11-20', 30, 25), date('2026-11-23', 74, 70, counts([GN, 60], [BS, 14]))];

describe('처음 여는 날', () => {
  test('오늘 결과가 적으면 앞 개찰일을 열고, 13건이 되거나 절반을 넘으면 오늘을 연다', () => {
    const open = (total: number, awardedCount: number) =>
      latestReadyDay([...PAST, date(TODAY, total, awardedCount)], TODAY);
    expect([open(200, 12), open(200, 13), open(10, 5), open(10, 6)]).toEqual([
      '2026-11-23',
      TODAY,
      '2026-11-23',
      TODAY
    ]);
  });

  test('앞으로 올 날과 목록보다 이른 날은 가장 최근 개찰일로 보낸다', () => {
    const list = { from: '2025-11-25', days: PAST };
    const open = (day: string | null) => dayToOpen(day, list, TODAY);
    expect([open(null), open('2026-12-01'), open('2024-01-02')]).toEqual([
      '2026-11-23',
      '2026-11-23',
      '2026-11-23'
    ]);
    expect(open('2026-11-22')).toBe('2026-11-22');
    expect(dayToOpen(null, { from: '2025-11-25', days: [] }, TODAY)).toBeNull();
  });

  test('화살표는 고른 지역에 공고가 있는 날로 건너뛰고 오늘 뒤로는 가지 않는다', () => {
    const days = [...PAST, date(TODAY, 5, 0), date('2026-11-26', 9, 0)];
    const step = (from: string, direction: 1 | -1, sido: string | null) =>
      neighborDay(from, direction, days, { sido, today: TODAY });
    expect(step('2026-11-23', 1, null)).toBe(TODAY);
    expect(step(TODAY, 1, null)).toBeNull();
    expect(step('2026-11-23', -1, BS)).toBeNull();
    expect(step('2026-11-22', -1, GN)).toBe('2026-11-20');
  });
});

const myDay = (bySido: DayCounts['bySido'], on = '2026-11-23'): DayCounts => ({
  day: on,
  total: 1,
  bySido
});

describe('어느 시도로 여는가', () => {
  const day = '2026-11-23';
  test('그날 내 공고, 최근 1년 내 공고, 그날 개찰 차례로 본다', () => {
    expect(homeSido(day, PAST, [myDay(counts([BS, 2], [GN, 1]))])).toBe(BS);
    expect(homeSido(day, PAST, [myDay(counts([BS, 2]), '2026-11-02')])).toBe(BS);
    expect(homeSido(day, PAST, [])).toBe(GN);
    expect(homeSido('2026-11-22', PAST, [])).toBeNull();
  });

  test('공고가 370건을 넘는 날만 내 시도로 열고, 직접 고른 지역은 유지한다', () => {
    expect([shownSido(null, 370, GN), shownSido(null, 371, GN)]).toEqual([null, GN]);
    expect([shownSido('all', 2_000, GN), shownSido(BS, 10, GN)]).toEqual([null, BS]);
  });

  test('목록에 없는 날과 시도는 0건이다', () => {
    expect([countIn(PAST[1], null), countIn(PAST[1], BS), countIn(PAST[1], '9011')]).toEqual([
      74, 14, 0
    ]);
    expect(countIn(undefined, null)).toBe(0);
  });
});
