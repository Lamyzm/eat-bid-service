/** @module 책임: 일괄 연장 줄이 누르기 전에 이름으로 말할 고객, 곧 지난번 기간이 고른 기간과 다른 곳을 고르고 글로 옮긴다(admin-area §7.2). */
import type { OperatorCustomerSummary } from '@/api/operator';

/** 지난번 기간이 고른 기간과 다르거나 개월 수가 아니라 날짜로 받은 고객이다. 없으면 빈 글이다. */
export function differingPeriodText(
  customers: readonly OperatorCustomerSummary[],
  months: number,
  nameOf: (customer: OperatorCustomerSummary) => string
): string {
  const differing = customers.flatMap((customer) => {
    const last = customer.pass.lastPass?.months ?? null;
    if (last === months) return [];
    return [`${nameOf(customer)} ${last === null ? '날짜 지정' : `${last}달`}`];
  });
  return differing.length === 0 ? '' : `지난번 기간이 다른 곳 · ${differing.join(', ')}`;
}
