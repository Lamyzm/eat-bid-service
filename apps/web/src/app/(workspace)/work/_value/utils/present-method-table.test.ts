import { describe, expect, test } from 'bun:test';

import type { SelectedSource } from '@/entities/value-method/utils/selected-source';

import { methodRows, monthRows } from './present-method-table';
import { methodBars, selectedWins, type MethodWire } from './present-methods';

const figures = (compared: number, won: number, replayWon: number) => ({
  compared,
  won,
  wonAmount: { amount: String(won * 5_000_000), currency: 'KRW' },
  replayWon,
  replayAmount: { amount: String(replayWon * 5_000_000), currency: 'KRW' }
});
const method = (name: string, replayWon: number, compared = 100) =>
  ({
    method: name,
    figures: figures(compared, 10, replayWon),
    months: [
      { month: '2026-11', figures: figures(compared, 4, replayWon) },
      { month: '2026-12', figures: figures(0, 0, 0) }
    ]
  }) as unknown as MethodWire;
const METHODS = [method('selected', 14), method('k2', 20), method('b0', 5), method('v6', 0, 0)];
const MIXED: SelectedSource = {
  sole: null,
  months: [
    { month: '2026-11', method: 'v6' },
    { month: '2026-12', method: 'k2' }
  ]
};
const K2_ONLY: SelectedSource = { sole: 'k2', months: [{ month: '2026-11', method: 'k2' }] };
/** 낙찰 수는 K2와 같지만 사업장끼리 나눈 값이다. */
const DIVIDED: SelectedSource = { sole: null, months: [{ month: '2026-11', method: null }] };

describe('방식별 1년 성적(present-methods·present-method-table)', () => {
  test('접힌 칸은 표에 보이는 값의 낙찰 수와 나머지 방식의 막대다', () => {
    expect(selectedWins(METHODS)).toBe(14);
    expect(methodBars(METHODS, null).map(({ name, won, ratio }) => [name, won, ratio])).toEqual([
      ['eatbid K2', 20, 1],
      ['eatbid B0', 5, 0.25],
      ['eatbid V6', null, 0]
    ]);
  });

  test('내가 넣은 값이 첫 줄이고, 견준 공고가 없는 방식은 0건이 아니라 모름이다', () => {
    expect(
      methodRows(METHODS, MIXED).map(({ name, compared, won }) => [name, compared, won])
    ).toEqual([
      ['내가 넣은 값', '100', '10'],
      ['eatbid 추천', '100', '14'],
      ['eatbid K2', '100', '20'],
      ['eatbid B0', '100', '5'],
      ['eatbid V6', '0', '–']
    ]);
  });

  test('달마다의 막대는 가장 많은 칸에 맞추고 견준 공고가 없는 달은 모름이다', () => {
    const { columns, rows } = monthRows(METHODS, MIXED);
    expect(columns).toHaveLength(5);
    expect(rows[0]?.name).toBe('11월');
    expect(rows[0]?.cells.map(({ text, ratio }) => [text, ratio])).toEqual([
      ['4', 0.2],
      ['14', 0.7],
      ['20', 1],
      ['5', 0.25],
      ['–', null]
    ]);
    expect(rows[1]?.cells.every(({ ratio }) => ratio === null)).toBe(true);
  });

  test('고른 방식이 모두 K2면 K2의 막대·줄·열이 따로 서지 않는다', () => {
    expect(methodBars(METHODS, 'k2').map(({ name, sole }) => [name, sole])).toEqual([
      ['eatbid 추천', 'k2'],
      ['eatbid B0', null],
      ['eatbid V6', null]
    ]);
    expect(methodRows(METHODS, K2_ONLY).map(({ name, sole }) => [name, sole])).toEqual([
      ['내가 넣은 값', null],
      ['eatbid 추천', 'k2'],
      ['eatbid B0', null],
      ['eatbid V6', null]
    ]);
    const { columns, rows } = monthRows(METHODS, K2_ONLY);
    expect(columns).toHaveLength(4);
    expect(rows.flatMap(({ cells }) => cells).every(({ source }) => source === null)).toBe(true);
  });

  test('고른 방식이 섞였으면 줄 설명과 달 칸이 어느 달이 어느 방식인지 말한다', () => {
    expect(methodRows(METHODS, MIXED)[1]?.note).toBe('11월 V6, 12월 K2');
    const cells = monthRows(METHODS, MIXED).rows.map((row) => row.cells[1]?.source);
    expect(cells).toEqual(['V6', 'K2']);
  });

  test('낙찰 수가 K2와 같아도 서버가 같은 방식이라고 하지 않으면 합치지 않는다', () => {
    const same = [method('selected', 20), method('k2', 20), method('b0', 5), method('v6', 0, 0)];
    const rows = methodRows(same, DIVIDED);
    expect(rows).toHaveLength(5);
    expect(rows[1]).toMatchObject({ sole: null, won: '20', note: '달마다 선정한 방식의 값' });
    expect(monthRows(same, DIVIDED).rows[0]?.cells[1]?.source).toBeNull();
  });
});
