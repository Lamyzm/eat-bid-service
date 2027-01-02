import { describe, expect, test } from 'bun:test';

import { readSeats, seatCodes, seatNameOf } from './seat-picture';

const TABLE = readSeats(`
    . 11
  12  .
`);

describe('글자로 그린 시군구 타일(seat-picture)', () => {
  test('보이는 대로 줄과 칸을 읽고 점은 비운다', () => {
    expect([...TABLE]).toEqual([
      ['11', { row: 1, column: 2 }],
      ['12', { row: 2, column: 1 }]
    ]);
  });

  test('배치에 없는 코드는 마지막 줄 아래에 차례대로 이어 붙인다', () => {
    const { columns, rows, seats } = seatCodes(['11', '12', '90', '91', '92'], TABLE);
    expect({ columns, rows }).toEqual({ columns: 2, rows: 4 });
    expect(seats.get('90')).toEqual({ row: 3, column: 1 });
    expect(seats.get('92')).toEqual({ row: 4, column: 1 });
  });

  test('배치에 하나도 없는 시도도 격자를 세운다', () => {
    expect(seatCodes(['1', '2'], new Map())).toMatchObject({ columns: 5, rows: 1 });
  });

  test('이름 끝의 시, 군, 구를 떼고 두 글자 이름은 그대로 둔다', () => {
    expect(['창원시', '의령군', '강서구', '중구'].map(seatNameOf)).toEqual([
      '창원',
      '의령',
      '강서',
      '중구'
    ]);
  });
});
