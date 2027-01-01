import { describe, expect, test } from 'bun:test';

import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

import { pastSpan } from './past-span';

const dayOf = (month: number) => `2026-${String(month).padStart(2, '0')}-15T02:00:00Z`;
/** 달마다 두 건씩 낙찰이 났다. */
const MONTHLY = Array.from({ length: 24 }, (_, index) => ({
  auctionId: String(index),
  openedAt: dayOf(Math.floor(index / 2) + 1)
})) as unknown as readonly Round[];
const YEAR_END = '2026-12-31T05:00:00Z';

describe('지난 낙찰에서 세운 공고를 부르는 말', () => {
  test('가장 최근 공고까지 서면 최근이다', () => {
    expect(pastSpan(MONTHLY, dayOf(12), YEAR_END)).toEqual({
      few: '최근 12건',
      period: '이 학교 최근 2년 낙찰'
    });
  });

  test('몇 달 지난 공고는 세운 공고만 이 무렵이고 기간은 오늘까지다', () => {
    expect(pastSpan(MONTHLY, dayOf(5), YEAR_END)).toEqual({
      few: '이 무렵 12건',
      period: '이 학교 최근 2년 낙찰'
    });
  });

  test('한 해 넘게 지난 공고는 낙찰이 적어 모두 서도 최근이라고 부르지 않는다', () => {
    expect(pastSpan(MONTHLY.slice(-3), dayOf(12), '2027-12-31T05:00:00Z')).toEqual({
      few: '이 무렵 12건',
      period: '이 공고 무렵 2년 낙찰'
    });
  });
});
