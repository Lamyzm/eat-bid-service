import { describe, expect, test } from 'bun:test';

import { layoutLiveGroups, layoutStreams, stackOffset, streamCountOf } from './live-layout';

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

describe('넓은 창에서 목록을 줄기로 나누기', () => {
  const rowsOf = (prefix: string, count: number) =>
    Array.from({ length: count }, (_unused, index) => `${prefix}${index + 1}`);
  const groups = [
    { key: 'A', hasHead: true, rows: rowsOf('a', 6) },
    { key: 'B', hasHead: true, rows: rowsOf('b', 8) },
    { key: 'C', hasHead: true, rows: rowsOf('c', 3) }
  ];
  const layout = layoutLiveGroups(groups, (row) => row);

  test('자리 순서를 지킨 채 줄기마다 자리 수를 고르게 나눈다', () => {
    const plan = layoutStreams(layout, 2);
    expect(plan.count).toBe(2);
    expect([plan.places.get('b2')?.stream, plan.places.get('b3')?.stream]).toEqual([0, 1]);
    // 둘째 줄기는 끊긴 B 머리 사본 하나를 더 얹는다.
    expect(plan.columns.map((column) => column.rows + column.heads)).toEqual([10, 11]);
  });

  test('묶음 한가운데서 끊기면 다음 줄기 맨 위에 그 묶음 머리를 다시 세운다', () => {
    const plan = layoutStreams(layout, 2);
    expect(plan.continuations.map((item) => [item.key, item.place.stream])).toEqual([
      ['cont:1:B', 1]
    ]);
    expect(plan.places.get('b3')).toEqual({ stream: 1, rowsBefore: 0, headsBefore: 1 });
  });

  test('앞 줄에 붙어야 하는 줄(재공고 하위 줄)은 앞 줄과 같은 줄기에 둔다', () => {
    const plan = layoutStreams(layout, 2, (row) => row === 'b3');
    expect([plan.places.get('b3')?.stream, plan.places.get('b4')?.stream]).toEqual([0, 1]);
  });

  test('머리가 줄기 끝에 홀로 남지 않게 머리 앞에서 끊는다', () => {
    const plan = layoutStreams(
      layoutLiveGroups(
        [
          { key: 'x', hasHead: true, rows: rowsOf('x', 7) },
          { key: 'y', hasHead: true, rows: rowsOf('y', 9) }
        ],
        (row) => row
      ),
      2
    );
    expect(plan.places.get('head:y')?.stream).toBe(1);
    expect(plan.continuations).toEqual([]);
  });

  test('목록이 짧으면 폭이 넓어도 줄기를 자리 수만큼만 세운다', () => {
    expect(streamCountOf(20, 6)).toBe(2);
    expect(streamCountOf(7, 6)).toBe(1);
    expect(streamCountOf(200, 6)).toBe(6);
    expect(layoutStreams(layout, 6).count).toBe(2);
  });

  test('줄기가 하나면 원래 자리와 같다', () => {
    const plan = layoutStreams(layout, 1);
    for (const slot of layout.slots) {
      expect(plan.places.get(slot.key)).toEqual({
        stream: 0,
        rowsBefore: slot.rowsBefore,
        headsBefore: slot.headsBefore
      });
    }
  });
});
