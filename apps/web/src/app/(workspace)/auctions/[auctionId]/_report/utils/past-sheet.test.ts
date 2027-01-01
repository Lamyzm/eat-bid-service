import { describe, expect, test } from 'bun:test';

import {
  roundOf,
  STANDING,
  valuesOf
} from '@/app/(workspace)/auctions/[auctionId]/__fixtures__/values';
import { faceSeries } from '@/app/(workspace)/auctions/[auctionId]/_past/utils/past-series';

import { pastSheet } from './past-sheet';

const ROUNDS = [
  roundOf('1', '2026-09-10T02:00:00Z', { 91: '88.900' }),
  roundOf('2', '2026-12-10T02:00:00Z', { 91: '88.700' })
];

describe('보고서의 지난 낙찰 표', () => {
  test('그림에 선 줄과 같은 줄에 하한을 더하고, 추천은 서버가 준 값을 그대로 싣는다', () => {
    const values = valuesOf([
      { auctionId: '1', replay: '88.451' },
      { auctionId: '2', replay: '88.452' }
    ]);
    const { rows } = pastSheet(
      ROUNDS,
      faceSeries(ROUNDS, STANDING, values, { now: null, isReading: false })
    );
    expect(rows.map(({ name }) => name)).toEqual(['가나푸드', '실제 낙찰', 'eatbid 추천', '하한']);
    expect(rows[2]?.cells).toEqual(['88.451', '88.452']);
  });
});
