import { describe, expect, test } from 'bun:test';

import {
  roundOf,
  STANDING,
  valuesOf
} from '@/app/(workspace)/auctions/[auctionId]/__fixtures__/values';
import { recommendedNameOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';

import { countReplay } from './replay-count';
import { presentReplay } from './replay-rows';

const ROUNDS = [
  roundOf('1', '2026-09-10T02:00:00Z', { 91: '88.900' }),
  roundOf('2', '2026-12-10T02:00:00Z', { 91: '88.700' })
];
const models = { k2: '88.400', v6: '88.300', b0: '88.200' };
/** 9월과 12월 공고의 추천 값이다. 12월 값만 낙찰했을 값이다. */
const replayed = (september: string, december: string) => [
  { auctionId: '1', month: '2026-09', replay: september, models },
  { auctionId: '2', month: '2026-12', replay: december, won: true, models }
];
const SOLE = valuesOf(replayed('88.400', '88.400'), { '2026-09': 'k2', '2026-12': 'k2' }, 'k2');
const MIXED = valuesOf(replayed('88.300', '88.400'), { '2026-09': 'v6', '2026-12': 'k2' });
const SPLIT = valuesOf(replayed('88.451', '88.452'), { '2026-09': null, '2026-12': null });

const chipsOf = (values: typeof SOLE) =>
  countReplay(ROUNDS, values, STANDING).methods.map(({ name, sole, won }) => [name, sole, won]);

describe('접힌 칸의 단추', () => {
  test('추천이 모두 K2와 같으면 추천과 K2가 한 칸이고 건수는 서버가 추천으로 센 것이다', () => {
    expect(chipsOf(SOLE)).toEqual([
      ['추천', 'k2', 1],
      ['V6', null, 0],
      ['B0', null, 0]
    ]);
  });

  test('달마다 다르거나 나눈 값이면 추천과 방식 셋이 따로 선다', () => {
    for (const values of [MIXED, SPLIT])
      expect(chipsOf(values)).toEqual([
        ['추천', null, 1],
        ['K2', null, 0],
        ['V6', null, 0],
        ['B0', null, 0]
      ]);
  });

  test('낙찰했을 공고는 추천 값과 그 달의 방식을 함께 갖는다', () => {
    const { pickedRounds } = countReplay(ROUNDS, MIXED, STANDING);
    expect(pickedRounds.map(({ rate, same }) => [rate.text, same])).toEqual([['88.400', 'k2']]);
  });
});

describe('펼친 표', () => {
  const linesOf = (values: typeof SOLE) =>
    presentReplay(ROUNDS, values, STANDING).lines.map(({ name, method, note }) => ({
      name: method === null ? name : recommendedNameOf(method),
      note
    }));

  test('추천이 모두 K2와 같으면 추천 줄 하나가 K2까지 말한다', () => {
    const lines = linesOf(SOLE);
    expect(lines.map(({ name }) => name)).toEqual([
      '가나푸드',
      'eatbid 추천 K2',
      'eatbid V6',
      'eatbid B0'
    ]);
  });

  test('달마다 다르면 공고의 칸마다 그 달의 방식을 적는다', () => {
    const { lines, rows } = presentReplay(ROUNDS, MIXED, STANDING);
    expect(lines.map(({ key }) => key)).toEqual(['mine', 'eatbid', 'k2', 'v6', 'b0']);
    // 열이 다섯이라 머리는 줄인 이름이다.
    expect(lines.map(({ head }) => head)).toEqual(['가나푸드', '추천', 'K2', 'V6', 'B0']);
    expect(lines[1]?.note).toBe('달마다 선정한 방식의 값');
    // 최근 공고부터 선다.
    expect(rows.map(({ cells }) => [cells[1]?.rate.text, cells[1]?.method])).toEqual([
      ['88.400', 'k2'],
      ['88.300', 'v6']
    ]);
  });

  test('나눈 값은 서버가 추천으로 준 값 그대로이고 방식을 붙이지 않는다', () => {
    const { rows } = presentReplay(ROUNDS, SPLIT, STANDING);
    expect(rows.map(({ cells }) => [cells[1]?.rate.text, cells[1]?.method])).toEqual([
      ['88.452', null],
      ['88.451', null]
    ]);
    expect(linesOf(SPLIT)[1]).toEqual({ name: 'eatbid 추천', note: '달마다 선정한 방식의 값' });
  });
});
