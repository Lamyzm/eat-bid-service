import { describe, expect, test } from 'bun:test';

import {
  accountPassAfter,
  customerRow
} from '@/app/(admin)/admin/customers/__fixtures__/customers';
import { extendedSummary, placeRows } from './pinned-rows';

const row = (workspaceId: string) => customerRow({ workspaceId });
const idsOf = (rows: ReturnType<typeof placeRows>) => rows.map((customer) => customer.workspaceId);

describe('방금 연장한 줄의 자리', () => {
  test('만료일이 멀어져 뒤로 간 줄을 누른 자리에 그대로 둔다', () => {
    const reread = [row('2'), row('3'), row('1')];
    const placed = placeRows(reread, new Map([['1', { index: 0, held: null }]]));
    expect(idsOf(placed)).toEqual(['1', '2', '3']);
  });

  test('거른 목록에서 빠진 줄은 저장한 판으로 만든 줄이 자리를 지킨다', () => {
    const placed = placeRows([row('2'), row('3')], new Map([['1', { index: 1, held: row('1') }]]));
    expect(idsOf(placed)).toEqual(['2', '1', '3']);
  });

  test('다시 읽은 줄이 있으면 들고 있던 줄보다 앞선다', () => {
    const fresh = customerRow({ workspaceId: '1', monthBidCount: 99 });
    const placed = placeRows([fresh], new Map([['1', { index: 0, held: row('1') }]]));
    expect(placed).toEqual([fresh]);
  });

  test('일괄 연장으로 빠진 줄은 들고 있던 줄이 없으므로 함께 빠진다', () => {
    const placed = placeRows([row('2')], new Map([['1', { index: 0, held: null }]]));
    expect(idsOf(placed)).toEqual(['2']);
  });
});

describe('연장한 뒤의 줄', () => {
  test('명령이 돌려준 새 만료일과 취소 기한을 싣는다', () => {
    const { pass } = extendedSummary(
      customerRow({ pass: { state: 'ending' } }),
      accountPassAfter()
    );
    expect(pass.state).toBe('active');
    expect(pass.endsAt).toBe('2027-04-30T15:00:00Z');
    expect(pass.latestEvent).toMatchObject({
      kind: 'extended',
      accountPassId: '71',
      cancelableUntil: '2027-01-06T01:00:00Z'
    });
  });

  test('만료된 계정을 연장하면 서버가 새로 켠 것으로 남겨도 이용 중으로 보인다', () => {
    const { pass } = extendedSummary(
      customerRow({ pass: { state: 'expired' } }),
      accountPassAfter({ kind: 'granted', previousEndsAt: null })
    );
    expect(pass.state).toBe('active');
    expect(pass.latestEvent?.kind).toBe('granted');
  });

  test('연장이 아닌 기록이면 줄을 바꾸지 않는다', () => {
    const customer = customerRow();
    const after = accountPassAfter({ kind: 'canceled' });
    expect(extendedSummary(customer, after)).toBe(customer);
  });
});
