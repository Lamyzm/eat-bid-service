import { describe, expect, test } from 'bun:test';

import { initialLiveRows, liveRowsReducer } from './live-rows-state';
import type { LiveRowKeying } from './merge-rows';

interface Row {
  readonly id: string;
  readonly order: number;
  readonly inside: boolean;
}

const keying: LiveRowKeying<Row> = {
  keyOf: (row) => row.id,
  compare: (left, right) => left.order - right.order,
  inScope: (row) => row.inside
};
const reduce = liveRowsReducer(keying);
const row = (id: string, order: number, inside = true): Row => ({ id, order, inside });

describe('즉시 반영 목록의 상태', () => {
  test('받은 줄은 끼우기 전까지 기다리고 조건 밖 줄은 건수만 센다', () => {
    const state = reduce(initialLiveRows([row('1', 5)]), {
      type: 'received',
      rows: [row('2', 1), row('3', 2, false)],
      asOf: '2026-12-14T01:40:00Z'
    });
    expect(state.rows.map((item) => item.id)).toEqual(['1']);
    expect(state.queue.map((item) => item.id)).toEqual(['2']);
    expect(state.outsideKeys).toEqual(['3']);
    expect(state.batch).toEqual({ id: 1, count: 1, asOf: '2026-12-14T01:40:00Z' });
  });

  test('사용자가 끼우면 강조할 줄과 초점 갈 줄을 남기고, 자동으로 끼우면 초점을 옮기지 않는다', () => {
    const waiting = reduce(initialLiveRows([row('1', 5)]), {
      type: 'received',
      rows: [row('2', 1)],
      asOf: '2026-12-14T01:40:00Z'
    });
    const auto = reduce(waiting, { type: 'release', moveFocus: false });
    expect(auto.rows.map((item) => item.id)).toEqual(['2', '1']);
    expect(auto.flash?.keys).toEqual(['2']);
    expect(auto.focus).toBeNull();
    const byHand = reduce(waiting, { type: 'release', moveFocus: true });
    expect(byHand.focus?.key).toBe('2');
  });

  test('다시 읽기 신호는 목록을 갈아엎지 않고 배너만 켠다', () => {
    const state = reduce(initialLiveRows([row('1', 5)]), { type: 'reload' });
    expect(state.reload).toBe(true);
    expect(state.rows.map((item) => item.id)).toEqual(['1']);
  });

  test('화면이 새 목록을 주면 기다리던 줄·배너·건수를 모두 버린다', () => {
    const busy = reduce(reduce(initialLiveRows([row('1', 5)]), { type: 'reload' }), {
      type: 'received',
      rows: [row('2', 1)],
      asOf: '2026-12-14T01:40:00Z'
    });
    const fresh = [row('9', 1)];
    expect(reduce(busy, { type: 'reset', source: fresh })).toEqual(initialLiveRows(fresh));
  });
});
