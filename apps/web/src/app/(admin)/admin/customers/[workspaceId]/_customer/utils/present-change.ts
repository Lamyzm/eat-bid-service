/**
 * @module 책임: 고객 변경 이력 판에 이용권 기록과 함께 끼우는 계정 쪽 기록(사업장 등록·빼기, 넣을 지역 변경, 새 고객에서 빼기)의 처리자·무엇을
 * 글을 만든다(ADR 0094 결정 4, #689). 지역 이름은 지역 목록으로 붙이고, 목록에 없거나 아직 못 읽었으면 `지역 N곳`으로 센다.
 */
import type { OperatorCustomerChange } from '@/api/operator';

import { businessNumberText } from '@/app/(admin)/admin/customers/_utils/present-customer';

/** code value id → 지역 이름이다. 모르면 null이다. */
export type AreaNameOf = (codeValueId: string) => string | null;

const REVOKER_TEXT = { customer: '고객', operator: '운영자', unknown: '–' } as const;

export function changeActorText(change: OperatorCustomerChange): string {
  switch (change.kind) {
    case 'business-registered':
      return '고객';
    case 'business-revoked':
      return REVOKER_TEXT[change.revoker];
    case 'area-changed':
    case 'new-customer-dismissed':
      return '운영자';
  }
}

function areasText(ids: readonly string[], nameOf: AreaNameOf): string {
  const names = ids.map(nameOf);
  if (names.every((name): name is string => name !== null)) return names.join(', ');
  return `지역 ${ids.length}곳`;
}

export function changeWhatText(change: OperatorCustomerChange, nameOf: AreaNameOf): string {
  switch (change.kind) {
    case 'business-registered':
      return `사업장 등록 · ${businessNumberText(change.businessNumber)}`;
    case 'business-revoked':
      return `사업장 빼기 · ${businessNumberText(change.businessNumber)}`;
    case 'area-changed': {
      const parts = [`넣을 지역 · ${businessNumberText(change.businessNumber)}`];
      if (change.addedCodeValueIds.length > 0) {
        parts.push(`추가: ${areasText(change.addedCodeValueIds, nameOf)}`);
      }
      if (change.removedCodeValueIds.length > 0) {
        parts.push(`빼기: ${areasText(change.removedCodeValueIds, nameOf)}`);
      }
      return parts.join(' · ');
    }
    case 'new-customer-dismissed':
      return '새 고객에서 빼기';
  }
}
