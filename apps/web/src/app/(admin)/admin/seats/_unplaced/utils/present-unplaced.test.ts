import { describe, expect, test } from 'bun:test';

import type { OperatorCustomerSummary } from '@/api/operator';
import { customerRow } from '@/app/(admin)/admin/customers/__fixtures__/customers';

import { maxNamedCustomers, presentUnplaced } from './present-unplaced';

const row = (
  workspaceId: string,
  name: OperatorCustomerSummary['name'] = { kind: 'operator', text: `손님${workspaceId}` }
) => customerRow({ workspaceId, name, seatAreas: [] });
const names = (...items: readonly OperatorCustomerSummary[]) =>
  presentUnplaced({ items: [...items], total: items.length }).named.map(({ name, no }) =>
    no === null ? name : `${name}, ${no}`
  );

describe('맡은 지역이 없는 고객', () => {
  test('정한 수까지만 이름을 적고 나머지는 전체 수에서 센다', () => {
    const items = Array.from({ length: maxNamedCustomers + 2 }, (_, index) => row(`${index + 1}`));
    const view = presentUnplaced({ items, total: 60 });
    expect(view.named).toHaveLength(maxNamedCustomers);
    expect(view.named[0]).toEqual({ workspaceId: '1', name: '손님1', no: null });
    expect([view.total, view.restCount]).toEqual([60, 60 - maxNamedCustomers]);
  });

  test('이름을 다 적었으면 나머지는 없다', () => {
    expect(presentUnplaced({ items: [row('1')], total: 1 }).restCount).toBe(0);
    expect(presentUnplaced({ items: [], total: 0 })).toEqual({ total: 0, named: [], restCount: 0 });
  });

  test('이름이 같거나 없는 고객에게만 번호를 붙인다', () => {
    const hong = { kind: 'operator', text: '홍길동' } as const;
    const firm = { kind: 'business', label: '예시푸드', otherBusinessCount: 2 } as const;
    expect(
      names(row('1', hong), row('2', firm), row('3', hong), row('4', { kind: 'unnamed' }))
    ).toEqual(['홍길동, 고객 1', '예시푸드', '홍길동, 고객 3', '이름 없음, 고객 4']);
  });

  test('띠에 적지 않은 고객과 이름이 같아도 번호를 붙인다', () => {
    const hong = { kind: 'operator', text: '홍길동' } as const;
    const others = Array.from({ length: maxNamedCustomers }, (_, index) => row(`${index + 2}`));
    expect(names(row('1', hong), ...others, row('99', hong))[0]).toBe('홍길동, 고객 1');
  });
});
