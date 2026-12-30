import { describe, expect, test } from 'bun:test';

import { awarded, FIXTURE_DAY, notice, openingDay, SIDO } from '../__fixtures__/opening-day';

import type { DayBody } from './day-body';
import { dayTotals } from './day-totals';

const body: DayBody = {
  day: FIXTURE_DAY,
  readSido: null,
  sido: null,
  opening: openingDay([awarded('1'), awarded('2'), notice('3', 'failed')]),
  mine: { rows: [] } as never
};
const listed = [
  { day: FIXTURE_DAY, total: 2, bySido: [{ sidoCodeValueId: SIDO.gyeongnam, count: 2 }] },
  { day: '2026-11-20', total: 9, bySido: [{ sidoCodeValueId: SIDO.busan, count: 9 }] }
];

describe('고른 날의 공고 수', () => {
  test('본문을 받은 날은 본문의 수를 쓴다', () => {
    const { total, bySido } = dayTotals(FIXTURE_DAY, listed, body);
    expect(total).toBe(3);
    expect(bySido.reduce((sum, { count }) => sum + count, 0)).toBe(3);
  });

  test('아직 받는 중인 날은 목록의 수를 먼저 보이고, 목록에 없는 날은 0건이다', () => {
    expect(dayTotals('2026-11-20', listed, body).total).toBe(9);
    expect(dayTotals('2026-11-21', listed, body)).toEqual({
      day: '2026-11-21',
      total: 0,
      bySido: []
    });
  });
});
