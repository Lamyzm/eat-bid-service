/**
 * @module 책임: 지난번 이용권의 기간과 사유를 연장하는 자리의 글로 옮긴다 — 일괄 연장 줄이 누르기 전에 이름으로 말할 고객과, 한 번 누름으로
 * 이을 수 없는 줄의 까닭이다(admin-area §7).
 */
import type { OperatorCustomerSummary } from '@/api/operator';
import { GRANT_REASON_TEXT } from '@/app/(admin)/admin/customers/_utils/present-customer';

/** 개월 수가 아니라 만료일을 골라 준 기간이다. */
const DATED_TEXT = '날짜 지정';

/** 한 번 누름으로 이을 수 없는 까닭이다. 기간이 개월 수가 아니거나, 시범·무료처럼 사유를 다시 골라야 한다. */
export function lastUnrepeatableText(customer: OperatorCustomerSummary): string {
  const last = customer.pass.lastPass;
  return last === null || last.months === null ? DATED_TEXT : GRANT_REASON_TEXT[last.reason];
}

/** 지난번 기간이 고른 기간과 다르거나 개월 수가 아니라 날짜로 받은 고객이다. 없으면 빈 글이다. */
export function differingPeriodText(
  customers: readonly OperatorCustomerSummary[],
  months: number,
  nameOf: (customer: OperatorCustomerSummary) => string
): string {
  const differing = customers.flatMap((customer) => {
    const last = customer.pass.lastPass?.months ?? null;
    if (last === months) return [];
    return [`${nameOf(customer)} ${last === null ? DATED_TEXT : `${last}달`}`];
  });
  return differing.length === 0 ? '' : `지난번 기간이 다른 고객 · ${differing.join(', ')}`;
}
