import { describe, expect, test } from 'bun:test';

import {
  roundOf,
  STANDING,
  valuesOf
} from '@/app/(workspace)/auctions/[auctionId]/__fixtures__/values';

import { pastLines } from './past-lines';
import { faceSeries } from './past-series';
import type { PastView } from './past-view';

const ROUNDS = [
  roundOf('1', '2026-09-10T02:00:00Z', { 91: '88.900' }),
  roundOf('2', '2026-12-10T02:00:00Z', { 91: '88.700' })
];
const VALUES = valuesOf([
  { auctionId: '1', replay: '88.451' },
  { auctionId: '2', replay: '88.452', won: true }
]);
const VIEW = { mode: 'trend', shown: {}, added: [] } as unknown as PastView;

describe('지난 낙찰의 eatbid 줄', () => {
  test('추천 한 줄만 서고 처음부터 켜지며, 값과 낙찰 여부는 서버가 준 것이다', () => {
    const lines = pastLines(
      { rounds: ROUNDS, businesses: [], standing: STANDING, values: VALUES, region: null },
      VIEW
    ).filter(({ name }) => name.startsWith('eatbid'));
    expect(lines.map(({ name, on }) => ({ name, on }))).toEqual([
      { name: 'eatbid 추천', on: true }
    ]);
    const [recommended] = lines;
    expect(ROUNDS.map((round) => recommended?.rateOf(round)?.text)).toEqual(['88.451', '88.452']);
    expect(ROUNDS.map((round) => recommended?.wonIn(round))).toEqual([false, true]);
    expect(ROUNDS.map((round) => recommended?.tagOf(round))).toEqual(['추천', '추천']);
  });
});

describe('접힌 지난 낙찰의 범례', () => {
  test('사업장, 실제 낙찰, 추천의 차례로 하나씩 선다', () => {
    expect(faceSeries(ROUNDS, STANDING, VALUES).map(({ name }) => name)).toEqual([
      '가나푸드',
      '실제 낙찰',
      'eatbid 추천'
    ]);
  });
});
