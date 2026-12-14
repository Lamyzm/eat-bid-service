import { describe, expect, test } from 'bun:test';

import { layoutLiveGroups, stackOffset } from './live-layout';

describe('끼어도 밀리지 않는 목록의 자리', () => {
  test('줄마다 앞에 놓인 머리 수와 줄 수를 세고 판 전체 높이를 낸다', () => {
    const layout = layoutLiveGroups(
      [
        { key: '10:00', hasHead: true, rows: ['a', 'b'] },
        { key: '12:00', hasHead: true, rows: ['c'] }
      ],
      (row) => row
    );
    expect(
      layout.slots.map((slot) => [slot.kind, slot.key, slot.rowsBefore, slot.headsBefore])
    ).toEqual([
      ['head', 'head:10:00', 0, 0],
      ['row', 'a', 0, 1],
      ['row', 'b', 1, 1],
      ['head', 'head:12:00', 2, 1],
      ['row', 'c', 2, 2]
    ]);
    expect([layout.rowCount, layout.headCount]).toEqual([3, 2]);
  });

  test('머리 없는 묶음은 줄만 쌓는다', () => {
    const layout = layoutLiveGroups(
      [{ key: 'all', hasHead: false, rows: ['a', 'b'] }],
      (row) => row
    );
    expect(layout.slots.map((slot) => slot.kind)).toEqual(['row', 'row']);
    expect(layout.headCount).toBe(0);
  });

  test('자리는 픽셀이 아니라 줄·머리 높이 변수의 식이다', () => {
    expect(stackOffset(2, 1)).toBe('calc(var(--live-row-h) * 2 + var(--live-head-h) * 1)');
  });
});
