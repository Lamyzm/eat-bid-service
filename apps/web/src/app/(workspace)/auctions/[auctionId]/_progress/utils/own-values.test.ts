import { describe, expect, test } from 'bun:test';

import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';

import { valuesAfter, valuesBefore } from './own-values';

type Before = Parameters<typeof valuesBefore>[0];

const businesses = [
  { businessId: '1', name: '가나푸드' },
  { businessId: '2', name: '다라축산' },
  { businessId: '3', name: '마바유통' }
] as unknown as readonly OwnBusiness[];
const bid = (value: string) => ({ rate: { value }, amount: { amount: '1000' } });
const eatbid = (modelId: string, value: string) => ({
  state: 'value',
  modelId,
  position: { baseRelativeRate: { value }, amount: { amount: '1000' } }
});
const before = (rows: readonly unknown[]) => ({ rows }) as unknown as Before;

describe('명단이 나오기 전 내 사업장의 값', () => {
  test('서버가 준 차례를 지키고 둘 다 보이는 사업장에만 차이를 둔다', () => {
    const rows = valuesBefore(
      before([
        { businessId: '1', bid: null, eatbid: eatbid('K2', '90.100') },
        { businessId: '2', bid: bid('90.200'), eatbid: eatbid('K2', '90.100') },
        { businessId: '3', bid: bid('90.050'), eatbid: eatbid('K2', '90.100') }
      ]),
      businesses
    );
    expect(rows.map(({ name, gap }) => [name, gap?.at ?? null])).toEqual([
      ['가나푸드', null],
      ['다라축산', 0.1],
      ['마바유통', -0.05]
    ]);
  });

  test('이용권이 없으면 차이도 만들지 않고, 값이 없는 공고와 구분한다', () => {
    const locked = valuesBefore(
      before([{ businessId: '1', bid: bid('90.200'), eatbid: { state: 'no-pass' } }]),
      businesses
    );
    expect(locked[0]?.gap).toBeNull();
    expect(locked[0]?.eatbid).toEqual({ kind: 'locked' });
    const none = valuesBefore(
      before([
        { businessId: '1', bid: bid('88.200'), eatbid: { state: 'not-offered' } },
        { businessId: '2', bid: null, eatbid: { state: 'floor-rate-excluded' } }
      ]),
      businesses
    );
    expect(none.map((row) => row.eatbid)).toEqual([
      { kind: 'none', byFloorRate: false },
      { kind: 'none', byFloorRate: true }
    ]);
  });

  test('값을 읽지 못한 사업장은 값을 내지 않는 공고와 구분해 남긴다', () => {
    const rows = valuesBefore(
      before([
        { businessId: '1', bid: null, eatbid: eatbid('K2', '90.100') },
        { businessId: '2', bid: null, eatbid: { state: 'not-computed' } }
      ]),
      businesses
    );
    expect(rows.map((row) => row.eatbid.kind)).toEqual(['value', 'not-computed']);
  });

  test('유찰된 공고도 이용권이 없던 사업장과 계산하지 않은 사업장을 나눠 적는다', () => {
    const after = (rows: readonly unknown[]) =>
      valuesAfter({ rows } as unknown as Parameters<typeof valuesAfter>[0], businesses);
    const missing = (businessId: string, reason: string) => ({
      businessId,
      bid: bid('90.200'),
      shownValue: { state: 'none', reason }
    });
    const value = { rate: { value: '90.100' }, amount: { amount: '1000' } };
    const rows = after([
      { businessId: '1', bid: bid('90.200'), shownValue: { state: 'value', value } },
      missing('2', 'outside-pass'),
      missing('3', 'not-computed')
    ]);
    expect(rows.map(({ eatbid: { kind } }) => kind)).toEqual(['value', 'locked', 'not-computed']);
    expect(after([missing('3', 'not-computed')])[0]?.eatbid.kind).toBe('none');
  });

  test('유찰된 공고는 넣지 않았어도 추천을 받은 사업장을 보이고, 둘 다 없는 사업장은 뺀다', () => {
    const value = { rate: { value: '90.100' }, amount: { amount: '1000' } };
    const rows = valuesAfter(
      {
        rows: [
          { businessId: '1', bid: null, shownValue: { state: 'value', value } },
          { businessId: '2', bid: null, shownValue: { state: 'none', reason: 'not-computed' } }
        ]
      } as unknown as Parameters<typeof valuesAfter>[0],
      businesses
    );
    expect(rows.map(({ name, bid: mine }) => [name, mine])).toEqual([['가나푸드', null]]);
  });
});
