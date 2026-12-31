/** @module 책임: 자리 창에서 고객 한 명을 설명하는 짧은 글(어느 사업장의 고객인지, 언제 넣었는지)을 만든다(#1600). */
import type { OperatorCustomerName, OperatorCustomerSummary } from '@/api/operator';
import { dateText } from '@/app/(admin)/admin/_utils/operator-text';
import { kstDateOfText } from '@/app/(admin)/admin/_utils/pass-dates';

/**
 * 찾은 고객 이름 옆의 글이다. 업체명으로 찾았으면 그 업체를 적어 왜 나왔는지 알게 한다. 이름이 이미 상호면 사업장 수만 적는다.
 */
export function customerHint(customer: OperatorCustomerSummary, q: string): string {
  const { businessCount } = customer;
  if (businessCount === 0) return '사업장 없음';
  const labels = (customer.businesses ?? []).flatMap((business) => business.label ?? []);
  const needle = q.replaceAll(/\s/gu, '');
  const matched = labels.find((label) => label.replaceAll(/\s/gu, '').includes(needle));
  const label = matched ?? labels[0];
  if (label === undefined || customer.name.kind === 'business') return `사업장 ${businessCount}곳`;
  return businessCount === 1 ? label : `${label} 외 ${businessCount - 1}곳`;
}

/** 들어 있는 고객 이름 옆의 글이다. 자리 응답은 이름만 주므로, 이름이 없으면 고객 번호로 가려낸다. */
export function accountHint(name: OperatorCustomerName, workspaceId: string): string | null {
  switch (name.kind) {
    case 'operator':
      return null;
    case 'business':
      return name.otherBusinessCount > 0 ? `사업장 ${name.otherBusinessCount + 1}곳` : null;
    case 'unnamed':
      return `고객 ${workspaceId}`;
  }
}

export function addedText(addedAt: string, asOf: string): string {
  return `${dateText(kstDateOfText(addedAt), kstDateOfText(asOf))} 넣음`;
}
