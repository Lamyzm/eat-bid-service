import { describe, expect, test } from 'bun:test';

import {
  roundOf,
  STANDING,
  valuesOf
} from '@/app/(workspace)/auctions/[auctionId]/__fixtures__/values';

import { countReplay } from './replay-count';
import { presentReplay } from './replay-rows';

const ROUNDS = [
  roundOf('1', '2026-09-10T02:00:00Z', { 91: '88.900' }),
  roundOf('2', '2026-12-10T02:00:00Z', { 91: '88.700' })
];
/** 12월 값만 낙찰했을 값이다. */
const VALUES = valuesOf([
  { auctionId: '1', replay: '88.451' },
  { auctionId: '2', replay: '88.452', won: true }
]);

describe('접힌 칸의 건수', () => {
  test('추천의 낙찰은 서버가 센 것이고, 실제 낙찰은 명단의 낙찰 업체로 센다', () => {
    const { notices, picked, mine, pickedRounds } = countReplay(ROUNDS, VALUES, STANDING);
    expect({ notices, picked, mine }).toEqual({ notices: 2, picked: 1, mine: 0 });
    expect(pickedRounds.map(({ rate, own }) => [rate.text, own])).toEqual([['88.452', false]]);
  });
});

describe('펼친 표', () => {
  test('실제로 넣은 값과 추천 두 줄을 견주고, 공고는 최근 것부터 선다', () => {
    const { lines, rows } = presentReplay(ROUNDS, VALUES, STANDING);
    expect(lines.map(({ name, won }) => [name, won])).toEqual([
      ['가나푸드', 0],
      ['eatbid 추천', 1]
    ]);
    expect(rows.map(({ cells }) => cells.map((cell) => cell?.rate.text))).toEqual([
      ['88.700', '88.452'],
      ['88.900', '88.451']
    ]);
  });
});
