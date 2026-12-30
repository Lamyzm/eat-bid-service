import { describe, expect, test } from 'bun:test';

import type { OperatorBusinessArea, OperatorCustomerBusiness } from '@/api/operator';
import type { SharedBusinessState } from '@/app/(admin)/admin/customers/[workspaceId]/_shared-customers/utils/shared-business';

import { areaCellOf, openRowOf, sharedCellOf } from './present-rows';

const businesses = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    registeredBusinessId: String(index + 1),
    status: 'learned'
  })) as unknown as OperatorCustomerBusiness[];
const unset = new Map([
  ['1', { source: 'operator' } as unknown as OperatorBusinessArea],
  ['2', { source: 'unset' } as unknown as OperatorBusinessArea]
]);

describe('처음 펼친 사업장', () => {
  test('세 곳까지는 첫 사업장을 펼치고 그보다 많으면 모두 접는다', () => {
    expect(openRowOf(businesses(3), undefined, false, null)).toBe('1');
    expect(openRowOf(businesses(4), undefined, false, null)).toBeNull();
    expect(openRowOf([], undefined, false, null)).toBeNull();
  });

  test('넣을 지역 링크로 왔으면 지역을 정하지 않은 사업장을 펼친다', () => {
    expect(openRowOf(businesses(4), undefined, true, unset)).toBe('2');
  });

  test('누른 뒤에는 누른 대로 둔다. 접은 것도 누른 것이다', () => {
    expect(openRowOf(businesses(3), null, true, unset)).toBeNull();
    expect(openRowOf(businesses(3), '3', true, unset)).toBe('3');
  });
});

describe('함께 넣은 고객 칸', () => {
  const shared = (over: object) =>
    sharedCellOf({
      kind: 'ready',
      business: { basis: 'bids', counterparts: [], counterpartCount: 0, ...over }
    } as unknown as SharedBusinessState);

  test('겹친 고객이 없으면 없음, 셀 수 없으면 0곳이 아니라 빈 칸이다', () => {
    expect(shared({})).toMatchObject({ kind: 'ready', text: '없음' });
    expect(shared({ basis: null }).kind).toBe('empty');
  });

  test('읽는 중과 실패를 값과 나눈다', () => {
    expect(sharedCellOf({ kind: 'reading' } as SharedBusinessState).kind).toBe('reading');
    expect(areaCellOf({ kind: 'reading' } as Parameters<typeof areaCellOf>[0], '1').kind).toBe(
      'reading'
    );
  });
});
