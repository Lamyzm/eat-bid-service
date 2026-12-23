import { describe, expect, test } from 'bun:test';

import { firstRows, receiveRows, showLatest } from './held-rows';

interface Row {
  readonly id: string;
  readonly winner: string | null;
}

const row = (id: string, winner: string | null = null): Row => ({ id, winner });
const keyOf = ({ id }: Row) => id;
const AS_OF = '2026-11-23T01:42:00Z';
const read = (rows: readonly Row[], scope = 'all') => ({ scope, rows, asOf: AS_OF });
const first = firstRows(read([row('2'), row('1')]));

describe('최근 줄 목록에 새 줄이 온 때', () => {
  test('읽는 중이 아니면 바로 끼우고 새 줄만 강조한다', () => {
    const next = receiveRows(first, read([row('3'), row('2'), row('1')]), keyOf, {
      reading: false
    });
    expect(next.shown.map(keyOf)).toEqual(['3', '2', '1']);
    expect(next.flash).toEqual({ id: 1, keys: ['3'], asOf: AS_OF });
    expect(next.waiting).toBe(0);
    expect(next.focus).toBeNull();
  });

  test('읽는 중이면 보던 줄을 그대로 두고 새 줄 수만 세며, 보던 줄의 바뀐 값은 고친다', () => {
    const next = receiveRows(first, read([row('4'), row('3'), row('2', '가나푸드')]), keyOf, {
      reading: true
    });
    expect(next.shown).toEqual([row('2', '가나푸드'), row('1')]);
    expect(next.waiting).toBe(2);
    expect(next.flash).toBeNull();
  });

  test('단추로 부르면 기다리던 줄을 끼우고 맨 위 줄로 초점을 옮긴다', () => {
    const held = receiveRows(first, read([row('3'), row('2')]), keyOf, {
      reading: true
    });
    const next = showLatest(held, keyOf, { moveFocus: true });
    expect(next.shown.map(keyOf)).toEqual(['3', '2']);
    expect(next.focus).toEqual({ id: 1, key: '3' });
    expect(next.waiting).toBe(0);
  });

  test('목록 끝까지 읽고 맨 위로 돌아오면 초점은 옮기지 않는다', () => {
    const held = receiveRows(first, read([row('3'), row('2')]), keyOf, {
      reading: true
    });
    expect(showLatest(held, keyOf, { moveFocus: false }).focus).toBeNull();
  });

  test('빈 목록이면 읽는 중이어도 첫 줄을 바로 보인다', () => {
    const next = receiveRows(firstRows(read([])), read([row('1')]), keyOf, { reading: true });
    expect(next.shown.map(keyOf)).toEqual(['1']);
    expect(next.waiting).toBe(0);
  });

  test('새 줄 없이 줄이 빠지기만 했어도 읽기를 마치면 마지막 답의 목록이 된다', () => {
    const held = receiveRows(first, read([row('2')]), keyOf, { reading: true });
    expect(held.shown.map(keyOf)).toEqual(['2', '1']);
    expect(showLatest(held, keyOf, { moveFocus: false }).shown.map(keyOf)).toEqual(['2']);
  });

  test('조건이 바뀌면 읽는 중이어도 새 목록으로 바꾸고 강조하지 않는다', () => {
    const next = receiveRows(first, read([row('9')], '612'), keyOf, { reading: true });
    expect(next.shown.map(keyOf)).toEqual(['9']);
    expect(next.flash).toBeNull();
    expect(next.waiting).toBe(0);
  });
});
