import { describe, expect, test } from 'bun:test';

import { enqueueRows, mergeRows, splitArrivals, type LiveRowKeying } from './merge-rows';

interface Row {
  readonly id: string;
  readonly dueAt: string;
  readonly area: string;
  readonly result?: string;
}

const keying: LiveRowKeying<Row> = {
  keyOf: (row) => row.id,
  compare: (left, right) => left.dueAt.localeCompare(right.dueAt),
  inScope: (row) => row.area === '김해'
};

const row = (id: string, dueAt: string, area = '김해', result?: string): Row => ({
  id,
  dueAt,
  area,
  ...(result === undefined ? {} : { result })
});

describe('받은 줄 끼우기', () => {
  test('새 줄은 정렬 자리에 들어가고 끼운 줄 가운데 가장 위 줄을 알려 준다', () => {
    const merged = mergeRows(
      [row('1', '10:00'), row('2', '12:00')],
      [row('3', '11:00'), row('4', '09:00')],
      keying
    );
    expect(merged.rows.map((item) => item.id)).toEqual(['4', '1', '3', '2']);
    expect(merged.insertedKeys).toEqual(['3', '4']);
    expect(merged.firstKey).toBe('4');
  });

  test('같은 줄이 바뀌어 다시 오면 옛 줄을 지우고 새 줄로 바꿔 끼운다', () => {
    const merged = mergeRows(
      [row('1', '10:00', '김해', '명단 대기')],
      [row('1', '10:00', '김해', '낙찰')],
      keying
    );
    expect(merged.rows).toEqual([row('1', '10:00', '김해', '낙찰')]);
  });

  test('정렬 값이 같은 줄은 앞뒤가 바뀌지 않는다', () => {
    const merged = mergeRows([row('1', '10:00'), row('2', '10:00')], [row('3', '10:00')], keying);
    expect(merged.rows.map((item) => item.id)).toEqual(['1', '2', '3']);
  });

  test('끼울 줄이 없으면 같은 목록을 그대로 돌려준다', () => {
    const current = [row('1', '10:00')];
    expect(mergeRows(current, [], keying).rows).toBe(current);
  });
});

describe('조건 안팎 가르기와 기다리기', () => {
  test('지금 조건 밖 줄은 끼울 줄에서 뺀다', () => {
    const arrivals = splitArrivals([row('1', '10:00'), row('2', '10:00', '양산')], keying);
    expect(arrivals.inScope.map((item) => item.id)).toEqual(['1']);
    expect(arrivals.outOfScope.map((item) => item.id)).toEqual(['2']);
  });

  test('한 묶음에 같은 줄이 두 번 오면 나중 것만 남긴다', () => {
    const arrivals = splitArrivals(
      [row('1', '10:00', '김해', '명단 대기'), row('1', '10:00', '김해', '낙찰')],
      keying
    );
    expect(arrivals.inScope).toEqual([row('1', '10:00', '김해', '낙찰')]);
  });

  test('기다리는 줄에 같은 줄이 다시 오면 나중 것으로 바꾼다', () => {
    const queue = enqueueRows(
      [row('1', '10:00', '김해', '명단 대기')],
      [row('1', '10:00', '김해', '낙찰'), row('2', '11:00')],
      keying
    );
    expect(queue.map((item) => [item.id, item.result])).toEqual([
      ['1', '낙찰'],
      ['2', undefined]
    ]);
  });
});
