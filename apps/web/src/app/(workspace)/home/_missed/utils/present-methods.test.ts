import { describe, expect, test } from 'bun:test';

import type { MyValueMethodWinsV1Response } from '@eatbid/contracts/api/v1/me';

import type { SelectedSource } from '@/entities/value-method/utils/selected-source';

import { replayFigures } from '@/app/(workspace)/home/__fixtures__/home';
import { comparisonIn, methodRows } from './present-methods';

type Method = MyValueMethodWinsV1Response['methods'][number];

const figures = replayFigures({ compared: 30, won: 4, replayWon: 9 });
const method = (name: Method['method'], counts: Parameters<typeof replayFigures>[0]): Method => ({
  method: name,
  figures: replayFigures(counts),
  months: []
});
const MIXED: SelectedSource = {
  sole: null,
  months: [
    { month: '2026-09', method: 'v6' },
    { month: '2026-10', method: 'k2' },
    { month: '2026-11', method: 'k2' }
  ]
};
const texts = (methods: readonly Method[] | null, picked = MIXED) =>
  methodRows(figures, methods === null ? null : { methods: [...methods], source: picked }).map(
    (row) => [row.name, row.figures?.won ?? null]
  );

describe('값 방식 표', () => {
  test('내가 넣은 값과 eatbid 추천은 방식 숫자를 읽기 전에도 서고, 방식 셋은 자리만 있다', () => {
    expect(texts(null)).toEqual([
      ['내가 넣은 값', '4건'],
      ['eatbid 추천', '9건'],
      ['eatbid K2', null],
      ['eatbid B0', null],
      ['eatbid V6', null]
    ]);
  });

  test('값이 있던 공고가 없는 방식은 비워 두고, 견줘 보니 하나도 없는 방식은 0건이다', () => {
    const methods = [method('k2', {}), method('b0', { compared: 12, replayWon: 0 })];
    expect(texts(methods).slice(2)).toEqual([
      ['eatbid K2', null],
      ['eatbid B0', '0건'],
      ['eatbid V6', null]
    ]);
  });

  test('강조하는 줄은 홈이 보이는 값을 낸 eatbid 추천 하나다', () => {
    expect(
      methodRows(figures, { methods: [], source: MIXED })
        .filter(({ shown }) => shown)
        .map(({ name }) => name)
    ).toEqual(['eatbid 추천']);
  });

  test('1년 내내 고른 방식이 하나면 그 방식 줄을 세우지 않고 이름을 eatbid 추천에 붙인다', () => {
    const rows = methodRows(figures, {
      methods: [method('k2', { compared: 12, replayWon: 9 })],
      source: { sole: 'k2', months: [{ month: '2026-09', method: 'k2' }] }
    });
    expect(rows.map(({ name, sole, note }) => [name, sole, note])).toEqual([
      ['내가 넣은 값', null, null],
      ['eatbid 추천', 'k2', null],
      ['eatbid B0', null, null],
      ['eatbid V6', null, null]
    ]);
  });

  test('고른 방식이 섞였으면 네 방식이 모두 서고 어느 달이 어느 방식인지 적는다', () => {
    const rows = methodRows(figures, { methods: [], source: MIXED });
    expect(rows).toHaveLength(5);
    expect(rows[1]).toMatchObject({ sole: null, note: '9월 V6, 10~11월 K2' });
  });

  test('달을 고르면 이미 받은 그달의 숫자와 그달의 방식으로 표를 다시 세운다', () => {
    const counts = { compared: 7, replayWon: 3 };
    const v6 = {
      ...method('v6', { compared: 30, replayWon: 12 }),
      months: [{ month: '2026-09', figures: replayFigures(counts) }]
    };
    const b0 = { ...method('b0', { compared: 30, replayWon: 8 }), months: [] };
    const all = { methods: [b0, v6], source: MIXED };
    const october = methodRows(replayFigures(counts), comparisonIn(all, '2026-10'));
    expect(october.map(({ name, sole }) => [name, sole])).toEqual([
      ['내가 넣은 값', null],
      ['eatbid 추천', 'k2'],
      ['eatbid B0', null],
      ['eatbid V6', null]
    ]);
    expect(october.at(-1)?.figures).toBeNull();
    const september = comparisonIn(all, '2026-09');
    expect(september.source).toEqual({ sole: 'v6', months: [{ month: '2026-09', method: 'v6' }] });
    expect(september.methods.map((row) => [row.method, row.figures.replayWon])).toEqual([
      ['v6', 3]
    ]);
  });
});
