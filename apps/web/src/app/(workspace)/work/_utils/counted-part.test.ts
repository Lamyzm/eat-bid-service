import { describe, expect, test } from 'bun:test';

import { countedNote, partOf } from './counted-part';

describe('어디까지 세었는지(counted-part)', () => {
  test('다 읽지 못했으면 수를 어디까지 세었는지 적는다', () => {
    expect(countedNote({ counted: 1100, hasMore: true })).toBe('마감이 빠른 1,100건 기준');
  });

  test('다음 쪽이 없고 모두 세었으면 기준을 적지 않는다', () => {
    expect(partOf(86, 86, false)).toBeNull();
    expect(partOf(80, 86, false)).toEqual({ counted: 80, hasMore: false });
    expect(partOf(100, 100, true)).toEqual({ counted: 100, hasMore: true });
  });

  test('공고는 다 읽었는데 값이 덜 왔으면 센 것이 앞의 공고라고 말하지 않는다', () => {
    expect(countedNote({ counted: 86, hasMore: false })).toBe('불러온 86건 기준');
  });
});
