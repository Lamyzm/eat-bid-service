import { describe, expect, test } from 'bun:test';

import {
  roundOf,
  STANDING,
  valuesOf
} from '@/app/(workspace)/auctions/[auctionId]/__fixtures__/values';
import { bidRateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';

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

describe('이 학교 공고의 표', () => {
  test('실제로 넣은 값과 추천을 견주고, 공고는 최근 것부터 선다', () => {
    const { lines, rows } = presentReplay(ROUNDS, VALUES, STANDING);
    expect(lines.map(({ name }) => name)).toEqual(['가나푸드', 'eatbid 추천']);
    expect(rows.map(({ cells }) => cells.map((cell) => cell?.rate.text))).toEqual([
      ['88.700', '88.452'],
      ['88.900', '88.451']
    ]);
  });

  test('하한에 몇 원 모자란 투찰은 %가 하한과 같아도 하한미달이라 적는다', () => {
    const round = roundOf('1', '2026-09-10T02:00:00Z');
    const short = { party: '91', rate: bidRateOf('88.000', true) };
    const listed = { ...round, points: [...(round.points ?? []), short] };
    const own = presentReplay([listed], VALUES, STANDING).rows[0]?.cells[0];
    expect([own?.rate.text, own?.low, own?.place]).toEqual(['88.000', true, '하한미달']);
  });
});
