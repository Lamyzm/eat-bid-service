import { describe, expect, test } from 'bun:test';

import { computedText, presentValueRail } from './present-value-rail';

const businesses = [
  { businessId: '1', number: 1, name: '사업장 1', supplierPartyId: null },
  { businessId: '2', number: 2, name: '사업장 2', supplierPartyId: null }
];

describe('개찰 전 값 칸 표시 모델', () => {
  test('계산 시각은 오늘·어제·날짜로 쓴다', () => {
    expect(computedText('2026-11-19T12:10:00Z', '2026-11-20T00:00:00Z')).toBe('어제 21:10 계산');
    expect(computedText('2026-11-20T00:10:00Z', '2026-11-20T01:00:00Z')).toBe('오늘 09:10 계산');
    expect(computedText('2026-11-10T00:10:00Z', '2026-11-20T01:00:00Z')).toBe(
      '11월 10일 09:10 계산'
    );
  });

  test('마감이 지나면 값 칸을 닫는다', () => {
    expect(presentValueRail(businesses, { state: 'not-open' }).kind).toBe('closed');
  });

  test('값이 나오는 사업장이 위다', () => {
    const view = presentValueRail(businesses, {
      state: 'open',
      computedAt: null,
      asOf: '2026-11-20T00:00:00Z',
      cells: [
        { registeredBusinessId: '1', cell: { state: 'not-receiving', reason: 'area-unset' } },
        {
          registeredBusinessId: '2',
          cell: {
            state: 'value',
            method: 'learned',
            position: {
              amount: { amount: '1000', currency: 'KRW' },
              baseRelativeRate: { value: '90.1112', unit: 'percentage-points' }
            },
            nationalReason: null
          }
        }
      ]
    });
    expect(view.kind === 'values' && view.businesses.map((row) => row.businessId)).toEqual([
      '2',
      '1'
    ]);
  });
});
