/**
 * @module 책임: 함께 넣은 상대 줄을 사업자번호마다 한 곳으로 묶고, 한 곳에 고객이 여럿일 때 고를 글을 만든다(#1709).
 */
import type { OperatorSharedUncountable } from '@/api/operator';

import { customerName, STANDING_TEXT, uncountableText } from './present-shared';

/** 한 곳의 줄이다. 첫 줄이 가장 많이 겹친 고객이다. */
export type CounterpartFirm<Row> = readonly [Row, ...Row[]];

/** 서버가 보낸 차례를 지킨다. 객체로 묶으면 열 자리 번호가 숫자 순서로 다시 선다. */
export function counterpartFirms<Row extends { readonly businessNumber: string }>(
  rows: readonly Row[]
): readonly CounterpartFirm<Row>[] {
  const firms = new Map<string, [Row, ...Row[]]>();
  for (const row of rows) {
    const firm = firms.get(row.businessNumber);
    if (firm === undefined) firms.set(row.businessNumber, [row]);
    else firm.push(row);
  }
  return [...firms.values()];
}

/** 넣을 지역을 정하지 않은 한 곳의 이름이다. 고객마다 상태가 다를 수 있어 여럿이면 상태를 붙이지 않는다. */
export function uncountableFirmText(firm: CounterpartFirm<OperatorSharedUncountable>): string {
  const [first, ...others] = firm;
  return others.length === 0 ? uncountableText(first) : customerName(first.customer);
}

/** 한 곳을 등록한 고객끼리는 상호가 같다. 운영자가 붙인 이름이 없으면 번호로 가린다. */
export function accountText(customer: OperatorSharedUncountable['customer']): string {
  const name =
    customer.name.kind === 'operator' ? customerName(customer) : `고객 ${customer.workspaceId}`;
  return `${name}(${STANDING_TEXT[customer.standing]})`;
}
