import { describe, expect, test } from 'bun:test';

import { countedNote, firmNote } from './firm-note';

describe('사업장별 목록의 건수', () => {
  test('전체, 오늘, 넣은 수를 차례로 적는다', () => {
    expect(firmNote({ total: 30, today: 12, entered: 3 })).toBe(
      '마감 전 30건, 오늘 마감 12건, 넣음 3건'
    );
  });

  test('모르는 수는 0으로 적지 않고 뺀다', () => {
    expect(firmNote({ total: 240, today: null, entered: null })).toBe('마감 전 240건');
  });

  test('다 읽지 못했으면 수를 어디까지 세었는지 적는다', () => {
    expect(countedNote({ counted: 1100, hasMore: true })).toBe('마감이 빠른 1,100건 기준');
  });

  test('공고는 다 읽었는데 값이 덜 왔으면 센 것이 앞의 공고라고 말하지 않는다', () => {
    expect(countedNote({ counted: 86, hasMore: false })).toBe('불러온 86건 기준');
  });
});
