import { describe, expect, test } from 'bun:test';

import { LOOKS } from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import { rateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';

import type { WholeLine } from './whole-lines';
import { wholeRange, wholeScale } from './whole-plot';
import { wholeTags } from './whole-tags';

const HEIGHT = 300;
const round = {
  auctionId: '1',
  openedAt: '2021-03-02T02:00:00Z',
  win: rateOf('88.4000'),
  floor: rateOf('88.0000'),
  spot: 0.1
};
const line = (key: WholeLine['key'], rest: Partial<WholeLine> = {}): WholeLine => ({
  key,
  kind: 'value',
  name: '실제 낙찰',
  look: LOOKS.won,
  on: true,
  cells: [],
  sum: { label: '모두', value: '' },
  bidsIn: null,
  ...rest
});
const others = line('own', {
  kind: 'group',
  bidsIn: () => [
    { name: '둘째', rate: rateOf('88.0004') },
    { name: '셋째', rate: rateOf('88.7000') }
  ]
});
const tagsOf = ({
  lines = [line('won'), line('gap'), others],
  offset = false,
  height = HEIGHT,
  winner = '예시푸드'
}: {
  lines?: readonly WholeLine[];
  offset?: boolean;
  height?: number;
  winner?: string | null;
} = {}) =>
  wholeTags({
    round,
    winner,
    lines,
    scale: wholeScale(wholeRange([round], lines, offset), height),
    height
  }).map(({ name, text }) => [name, text]);

describe('전체 기간에서 고른 공고의 값표', () => {
  test('낙찰은 업체 이름으로, 묶은 사업장은 하나씩 적는다', () => {
    expect(tagsOf()).toEqual([
      ['셋째', '88.700'],
      ['예시푸드', '88.400'],
      ['둘째', '88.000'],
      ['하한', '88.000']
    ]);
    expect(tagsOf({ winner: null })).toContainEqual(['실제 낙찰', '88.400']);
  });

  test('하한과의 차이를 볼 때 하한은 값을, 나머지는 차이를 적고 다른 값을 0으로 적지 않는다', () => {
    expect(tagsOf({ offset: true })).toEqual([
      ['셋째', '+0.700'],
      ['예시푸드', '+0.400'],
      ['둘째', '<0.001'],
      ['하한', '88.000']
    ]);
  });

  test('끈 줄은 적지 않고, 자리가 모자라면 뒤의 사업장부터 빠진다', () => {
    expect(tagsOf({ lines: [line('won'), line('gap', { on: false })] })).toEqual([
      ['예시푸드', '88.400']
    ]);
    expect(tagsOf({ height: 60 }).map(([name]) => name)).toEqual(['예시푸드', '하한']);
  });
});
