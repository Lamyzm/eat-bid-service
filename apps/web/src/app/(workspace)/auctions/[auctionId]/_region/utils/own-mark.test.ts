import { describe, expect, test } from 'bun:test';

import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import { rateDigits } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';

import { ownMarkOf } from './own-mark';

const businesses = [{ businessId: '1', name: '예시푸드' }] as unknown as readonly OwnBusiness[];
const money = (value: string) => ({ rate: { value }, amount: { amount: '1000' } });
const offer = { state: 'value', value: money('90.1239') };
const opened = (bid: string | null, state: 'awarded' | 'failed' = 'awarded') =>
  ({
    state: 'opened',
    outcome: { state },
    rows: [{ businessId: '1', bid: bid === null ? null : money(bid), shownValue: offer }]
  }) as unknown as Parameters<typeof ownMarkOf>[0];
const shown = (outcome: Parameters<typeof ownMarkOf>[0]) => {
  const mark = ownMarkOf(outcome, businesses, '1');
  return mark === null ? null : [mark.name, rateDigits(mark.rate)];
};

describe('지역 분포에 얹는 내 값', () => {
  test('명단이 나온 공고의 넣은 값은 결과 칸과 같은 끝자리로 적는다', () => {
    expect(shown(opened('89.0047'))).toEqual(['넣은 값', '89.005']);
  });

  test('명단이 나오기 전과 유찰된 공고의 넣은 값은 위 칸처럼 셋째 자리에서 버린다', () => {
    const before = {
      state: 'not-opened',
      beforeOpening: {
        rows: [{ businessId: '1', bid: money('89.0047'), eatbid: { state: 'no-pass' } }]
      }
    } as unknown as Parameters<typeof ownMarkOf>[0];
    expect(shown(before)).toEqual(['넣은 값', '89.004']);
    expect(shown(opened('89.0047', 'failed'))).toEqual(['넣은 값', '89.004']);
  });

  test('넣지 않았으면 받은 추천이고, 고른 사업장이 없으면 아무것도 얹지 않는다', () => {
    expect(shown(opened(null))).toEqual(['eatbid 추천', '90.123']);
    expect(ownMarkOf(opened('89.0047'), businesses, '2')).toBeNull();
  });
});
