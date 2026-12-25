import { describe, expect, test } from 'bun:test';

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

describe('방식별 1년 성적(present-methods·present-method-table)', () => {
  test('접힌 칸은 표에 보이는 값의 낙찰 수와 나머지 방식의 막대다', () => {
    expect(selectedWins(METHODS)).toBe(14);
    expect(methodBars(METHODS).map(({ name, won, ratio }) => [name, won, ratio])).toEqual([
      ['eatbid K2', 20, 1],
      ['eatbid B0', 5, 0.25],
      ['eatbid V6', null, 0]
    ]);
  });

  test('내가 넣은 값이 첫 줄이고, 견준 공고가 없는 방식은 0건이 아니라 모름이다', () => {
    expect(methodRows(METHODS).map(({ name, compared, won }) => [name, compared, won])).toEqual([
      ['내가 넣은 값', '100', '10'],
      ['eatbid 추천', '100', '14'],
      ['eatbid K2', '100', '20'],
      ['eatbid B0', '100', '5'],
      ['eatbid V6', '0', '–']
    ]);
  });

  test('달마다의 막대는 가장 많은 칸에 맞추고 견준 공고가 없는 달은 모름이다', () => {
    const { columns, rows } = monthRows(METHODS);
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
});
