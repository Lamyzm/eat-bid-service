import { describe, expect, test } from 'bun:test';

import { rateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';

import type { OwnHistory, WholeHistory } from './whole-history';
import { wholeLines } from './whole-lines';

const round = (auctionId: string, spot: number, win: string, floor: string | null = '88.000') => ({
  auctionId,
  openedAt: '2024-03-01T02:00:00Z',
  win: rateOf(win),
  floor: floor === null ? null : rateOf(floor),
  spot
});
const history: WholeHistory = {
  rounds: [
    round('1', 0.1, '88.100'),
    round('2', 0.2, '88.300'),
    round('3', 0.3, '88.900'),
    round('4', 2.5, '90.400', '90.000'),
    round('5', 2.6, '91.000', null)
  ],
  years: ['2024', '2025', '2026'],
  cut: null
};
const business = (index: number) => ({
  businessId: String(300 + index),
  name: `사업장 ${index}`,
  supplierPartyId: String(500 + index)
});
const businesses = Array.from({ length: 6 }, (_, index) => business(index + 1));
const book = (
  index: number,
  entries: readonly (readonly [string, string | null])[]
): OwnHistory => ({
  businessId: String(300 + index),
  rates: new Map(entries.map(([id, rate]) => [id, rate === null ? null : rateOf(rate)]))
});
const linesOf = (
  own: readonly OwnHistory[],
  {
    count = 2,
    shown = {},
    cut = null
  }: { count?: number; shown?: Record<string, boolean>; cut?: WholeHistory['cut'] } = {}
) =>
  wholeLines({ ...history, cut }, own, {
    businesses: businesses.slice(0, count),
    standing: businesses[0] ?? null,
    shown
  });

describe('전체 기간 표의 줄', () => {
  test('낙찰은 해마다 건수를 적고 공고가 없던 해는 비운다', () => {
    const [won] = linesOf([]);
    expect(won?.cells).toEqual(['3건', '–', '2건']);
    expect(won?.sum).toEqual({ label: '모두', value: '5건' });
  });

  test('오래된 공고가 빠진 학교의 합계는 모두라고 적지 않는다', () => {
    const [won] = linesOf([], { cut: { from: 3210, kept: 3000 } });
    expect(won?.sum).toEqual({ label: '최근', value: '5건' });
  });

  test('하한율이 달라진 해끼리도 견줄 수 있게 하한과의 차이의 가운데 값을 적는다', () => {
    const gap = linesOf([]).find(({ key }) => key === 'gap');
    expect(gap?.cells).toEqual(['+0.300', '–', '+0.400']);
    expect(gap?.sum).toEqual({ label: '가운데', value: '+0.350' });
  });

  test('사업장은 넣은 공고를 세고, 값을 모르는 공고도 넣은 것으로 센다', () => {
    const mine = linesOf([
      book(1, [
        ['1', '88.200'],
        ['2', null],
        ['그림에 없는 공고', '88.200']
      ])
    ]).find(({ key }) => key === 'mine');
    expect(mine?.cells).toEqual(['2건', '–', '–']);
    expect(mine?.sum.value).toBe('2건');
    expect(mine?.bidsIn?.('1')).toEqual([{ name: '사업장 1', rate: rateOf('88.200') }]);
    expect(mine?.bidsIn?.('2')).toEqual([]);
  });

  test('이 학교에 넣은 적이 없는 사업장은 줄을 세우지 않는다', () => {
    expect(linesOf([book(1, []), book(2, [])]).map(({ key }) => key)).toEqual(['won', 'gap']);
  });

  test('고른 사업장은 켜고 다른 사업장은 이름을 눌러야 켠다', () => {
    const own = [book(1, [['1', '88.200']]), book(2, [['1', '88.400']])];
    expect(linesOf(own).map(({ name, on }) => [name, on])).toEqual([
      ['실제 낙찰', true],
      ['하한과의 차이', true],
      ['사업장 1', true],
      ['사업장 2', false]
    ]);
    expect(linesOf(own, { shown: { 'own-502': true } }).at(-1)?.on).toBe(true);
  });

  test('사업장이 많으면 한 줄로 묶고, 값에는 넣은 사업장의 이름을 남긴다', () => {
    const own = businesses.map((_, index) => book(index + 1, [['1', `88.${index + 1}00`]]));
    const group = linesOf(own, { count: 6 }).at(-1);
    expect(group?.name).toBe('다른 내 사업장');
    expect(group?.cells).toEqual(['1건', '–', '–']);
    expect(group?.bidsIn?.('1').map(({ name }) => name)).toEqual([
      '사업장 2',
      '사업장 3',
      '사업장 4',
      '사업장 5',
      '사업장 6'
    ]);
  });
});
