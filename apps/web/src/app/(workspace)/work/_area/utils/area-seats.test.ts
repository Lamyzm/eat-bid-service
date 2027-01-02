import { describe, expect, test } from 'bun:test';

import { hasSeats, seatAreas } from './area-seats';

/** 시군구가 적힌 참가제한지역 코드를 본 시도다. */
const SIDOS = ['01', '02', '03', '04', '07', '08', '09', '10', '11', '12', '14', '15', '16', '18'];

describe('참가제한지역 타일의 자리(area-seats)', () => {
  test('어느 시도에서도 두 시군구가 한 자리에 겹치지 않는다', () => {
    for (const sidoCode of SIDOS) {
      const { seats } = seatAreas(sidoCode);
      const places = [...seats.values()].map(({ row, column }) => `${row}-${column}`);
      expect(new Set(places).size).toBe(places.length);
    }
  });

  test('코드는 다섯 자리이고 앞 두 자리가 시도다', () => {
    for (const sidoCode of SIDOS)
      for (const code of seatAreas(sidoCode).seats.keys())
        expect(code).toMatch(new RegExp(`^${sidoCode}\\d{3}$`, 'u'));
  });

  test('배치표에 없는 시군구는 빠지지 않고 마지막 줄 아래에 선다', () => {
    const before = seatAreas('15');
    const after = seatAreas('15', ['15999']);
    expect(after.seats.size).toBe(before.seats.size + 1);
    expect(after.seats.get('15999')).toEqual({ row: before.rows + 1, column: 1 });
  });

  test('시군구를 본 적이 없는 시도는 놓을 자리가 없다', () => {
    expect(hasSeats('15')).toBe(true);
    expect(hasSeats('05')).toBe(false);
  });
});
