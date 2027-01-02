import { describe, expect, test } from 'bun:test';

import { firmNote } from './firm-note';

describe('사업장별 목록의 건수', () => {
  test('전체, 오늘, 넣은 수를 차례로 적는다', () => {
    expect(firmNote({ total: 30, today: 12, entered: 3 })).toBe(
      '마감 전 30건, 오늘 마감 12건, 넣음 3건'
    );
  });

  test('모르는 수는 0으로 적지 않고 뺀다', () => {
    expect(firmNote({ total: 240, today: null, entered: null })).toBe('마감 전 240건');
  });
});
