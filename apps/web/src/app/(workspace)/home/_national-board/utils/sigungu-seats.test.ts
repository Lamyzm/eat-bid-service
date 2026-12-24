import { describe, expect, test } from 'bun:test';

import { FIXTURE_SIDOS } from '@/app/(workspace)/home/__fixtures__/national-regions';

import { seatSigungus } from './sigungu-seats';

const seatKeys = (codes: readonly string[]) =>
  [...seatSigungus(codes).seats.values()].map(({ row, column }) => `${row}/${column}`);

describe('시군구 타일의 자리', () => {
  test('알고 있는 모든 시군구가 저마다 다른 자리에 선다', () => {
    for (const { name, sigungus } of FIXTURE_SIDOS) {
      const codes = sigungus.map(([code]) => code);
      const keys = seatKeys(codes);
      expect({ name, seats: keys.length }).toEqual({ name, seats: codes.length });
      expect({ name, seats: new Set(keys).size }).toEqual({ name, seats: codes.length });
    }
  });

  test('시도마다 배치표에 빠진 시군구가 없다', () => {
    for (const { name, sigungus } of FIXTURE_SIDOS) {
      const codes = sigungus.map(([code]) => code);
      // 빠진 코드가 있으면 그 코드가 새 줄의 첫 칸을 먼저 차지해 모르는 코드가 뒤로 밀린다.
      const { seats } = seatSigungus([...codes, '990']);
      expect({ name, seat: seats.get('990') }).toEqual({
        name,
        seat: { row: seatSigungus(codes).rows + 1, column: 1 }
      });
    }
  });

  test('새로 생긴 시군구는 빼지 않고 마지막 줄 아래에 이어 붙인다', () => {
    const { columns, rows, seats } = seatSigungus(['65', '66', '67', '68', '69', '990', '991']);
    expect({ columns, rows }).toEqual({ columns: 3, rows: 3 });
    expect(seats.get('990')).toEqual({ row: 3, column: 1 });
    expect(seats.get('991')).toEqual({ row: 3, column: 2 });
  });

  test('배치를 모르는 시도도 다섯 칸 격자에 차례대로 선다', () => {
    const { columns, rows, seats } = seatSigungus(['990', '991', '992', '993', '994', '995']);
    expect({ columns, rows }).toEqual({ columns: 5, rows: 2 });
    expect(seats.get('995')).toEqual({ row: 2, column: 1 });
  });

  test('시군구가 하나도 없어도 한 줄은 있다', () => {
    expect(seatSigungus([])).toMatchObject({ rows: 1 });
  });
});
