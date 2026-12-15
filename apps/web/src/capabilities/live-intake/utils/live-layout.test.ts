import { describe, expect, test } from 'bun:test';

import { layoutLiveGroups, layoutStreams, stackOffset } from './live-layout';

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
  const groups = [
    { key: '08:00', hasHead: true, rows: ['a', 'b', 'c'] },
    { key: '09:00', hasHead: true, rows: ['d', 'e', 'f', 'g', 'h'] },
    { key: '10:00', hasHead: true, rows: ['i', 'j'] }
  ];
  const layout = layoutLiveGroups(groups, (row) => row);

  test('자리 순서를 지킨 채 줄기마다 자리 수를 고르게 나눈다', () => {
    const plan = layoutStreams(layout, 2);
    const streamOf = (key: string) => plan.places.get(key)?.stream;
    expect(['head:08:00', 'a', 'b', 'c', 'head:09:00', 'd', 'e'].map(streamOf)).toEqual([
      0, 0, 0, 0, 0, 0, 0
    ]);
    expect(['f', 'g', 'h', 'head:10:00', 'i', 'j'].map(streamOf)).toEqual([1, 1, 1, 1, 1, 1]);
    // 둘째 줄기는 끊긴 09:00 머리 사본 하나를 더 얹어 7자리다.
    expect(plan.columns.map((column) => column.rows + column.heads)).toEqual([7, 7]);
  });

  test('묶음 한가운데서 끊기면 다음 줄기 맨 위에 그 묶음 머리를 다시 세운다', () => {
    const plan = layoutStreams(layout, 2);
    expect(plan.continuations.map((item) => [item.key, item.place.stream])).toEqual([
      ['cont:1:09:00', 1]
    ]);
    expect(plan.places.get('f')).toEqual({ stream: 1, rowsBefore: 0, headsBefore: 1 });
  });

  test('머리가 줄기 끝에 홀로 남지 않게 머리 앞에서 끊는다', () => {
    const plan = layoutStreams(
      layoutLiveGroups(
        [
          { key: 'x', hasHead: true, rows: ['a', 'b'] },
          { key: 'y', hasHead: true, rows: ['c', 'd', 'e'] }
        ],
        (row) => row
      ),
      2
    );
    expect(plan.places.get('head:y')?.stream).toBe(1);
    expect(plan.continuations).toEqual([]);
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
