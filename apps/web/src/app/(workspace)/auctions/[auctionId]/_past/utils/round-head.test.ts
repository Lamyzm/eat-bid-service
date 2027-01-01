import { describe, expect, test } from 'bun:test';

import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

import { headOf, spansYears } from './round-head';

const rounds = ['2025-12-01', '2026-01-05', '2026-02-02'].map(
  (day, index) =>
    ({
      auctionId: String(index),
      openedAt: `${day}T02:00:00Z`,
      items: [],
      win: null
    }) as unknown as Round
);
const headsOf = (openId: string) =>
  rounds.map((_, index) => headOf(rounds, index, { compare: false, items: false, openId }));

describe('지난 낙찰의 머리', () => {
  test('해는 바뀌는 자리에만 적는다', () => {
    expect(headsOf('9').map((head) => head?.year)).toEqual(['25년', '26년', null]);
  });

  test('지금 연 공고가 그해의 첫 공고면 해를 날짜에 붙인다', () => {
    const heads = headsOf('1');
    expect(heads.map((head) => head?.open)).toEqual([false, true, false]);
    expect(heads.map((head) => head?.year)).toEqual(['25년', null, null]);
    expect(heads.map((head) => head?.day)).toEqual(['12.1', '26.1.5', '2.2']);
  });

  test('여러 해가 섞였는지는 한국 날짜로 본다', () => {
    expect(spansYears(rounds)).toBe(true);
    expect(spansYears(rounds.slice(1))).toBe(false);
  });
});
