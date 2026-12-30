import { describe, expect, test } from 'bun:test';

import type { OperatorBusinessArea, OperatorCustomerBusiness } from '@/api/operator';

import { areaTargetOf, businessTilesOf, emptyCountOf, openBusinessOf } from './present-tiles';

const business = (id: string, status: OperatorCustomerBusiness['status'] = 'learned') =>
  ({
    registeredBusinessId: id,
    businessNumber: `900000000${id}`,
    label: `가나푸드 ${id}`,
    status,
    sameNumberWorkspaceIds: []
  }) as unknown as OperatorCustomerBusiness;
const areas = new Map([
  ['1', { registeredBusinessId: '1', source: 'past-bids' } as unknown as OperatorBusinessArea],
  ['2', { registeredBusinessId: '2', source: 'unset' } as unknown as OperatorBusinessArea]
]);
const three = [business('1'), business('2', 'unobserved'), business('3')];

describe('사업장 칸', () => {
  test('등록한 차례로 칸을 채우고 칸 수를 넘은 뒤쪽 사업장만 넘은 칸이다', () => {
    expect(businessTilesOf(three, 2, null).map((tile) => tile.over)).toEqual([false, false, true]);
    expect(businessTilesOf(three, null, null).some((tile) => tile.over)).toBe(false);
  });

  test('투찰 기록이 없고 지역도 정하지 않은 사업장은 둘 다 말한다', () => {
    const [, second] = businessTilesOf(three, 5, areas);
    expect(second?.flags.map((flag) => flag.text)).toEqual([
      '투찰 기록 못 찾음',
      '넣을 지역 정하지 않음'
    ]);
  });

  test('칸 수를 정하지 않았거나 다 찼으면 빈 칸이 없다', () => {
    expect([emptyCountOf(5, 3), emptyCountOf(3, 3), emptyCountOf(2, 3)]).toEqual([2, 0, 0]);
    expect(emptyCountOf(null, 3)).toBe(0);
  });
});

describe('판에 펼칠 사업장', () => {
  const openId = (picked: string | null, target: string | null) =>
    openBusinessOf(three, picked, target)?.registeredBusinessId;

  test('고른 사업장을 열고, 그 사업장이 빠졌으면 처음 사업장으로 돌아간다', () => {
    expect(openId('3', null)).toBe('3');
    expect(openId('9', null)).toBe('1');
  });

  test('할 일 링크로 열 사업장은 고른 사업장 다음이다', () => {
    expect(openId(null, '2')).toBe('2');
    expect(openId('3', '2')).toBe('3');
  });

  test('할 일 링크는 지역을 정하지 않은 첫 사업장을 연다. 모두 정했거나 아직 읽지 않았으면 없다', () => {
    expect(areaTargetOf(three, areas)).toBe('2');
    expect(areaTargetOf([business('1')], areas)).toBeNull();
    expect(areaTargetOf(three, null)).toBeNull();
  });
});
