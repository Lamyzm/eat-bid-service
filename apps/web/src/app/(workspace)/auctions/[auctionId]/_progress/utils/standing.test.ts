import { describe, expect, test } from 'bun:test';

import { rateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { EatbidCell, OwnValue } from './own-values';
import { offerOf, standingValueOf } from './standing';

const VALUE: EatbidCell = {
  kind: 'value',
  modelId: 'k2',
  value: { rate: rateOf('88.139'), amount: '7561233.00' }
};

function own(businessId: string, eatbid: EatbidCell): OwnValue {
  return { businessId, name: '가나푸드', bid: null, eatbid, gap: null };
}

describe('첫 칸에 세울 사업장의 값', () => {
  test('고른 사업장의 값을 세운다', () => {
    const rows = [own('1', VALUE), own('2', { kind: 'not-computed' })];
    expect(standingValueOf(rows, '2')).toBe(rows[1] ?? null);
    expect(standingValueOf(rows, null)).toBeNull();
    expect(standingValueOf([], '1')).toBeNull();
  });

  test('어느 사업장에도 값을 내지 않는 공고는 세우지 않고, 고른 사업장만 없으면 그 자리를 지킨다', () => {
    const none: EatbidCell = { kind: 'none' };
    expect(standingValueOf([own('1', none), own('2', none)], '1')).toBeNull();
    const rows = [own('1', none), own('2', VALUE)];
    expect(standingValueOf(rows, '1')).toBe(rows[0] ?? null);
  });

  test('값이 있으면 비율과 금액을, 없으면 까닭을 적고 전국 값은 추천이라 부르지 않는다', () => {
    expect(offerOf(VALUE)).toEqual({ name: 'eatbid 추천', text: '88.139%', amount: '7561233.00' });
    expect(offerOf({ ...VALUE, modelId: 'national' }).name).toBe('전국 값');
    expect(offerOf({ kind: 'locked' })).toMatchObject({ text: '이용권 없음', amount: null });
    expect(offerOf({ kind: 'not-computed' })).toMatchObject({ text: '계산 전', amount: null });
    expect(offerOf({ kind: 'none' })).toMatchObject({ text: '값 없음', amount: null });
  });
});
