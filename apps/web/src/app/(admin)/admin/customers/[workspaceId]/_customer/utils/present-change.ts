/**
 * @module 책임: 고객 이력에 이용권 기록과 함께 끼우는 계정 쪽 기록(사업장 등록·삭제, 넣을 지역 변경, 새 고객에서 빼기)의 처리자·무엇을·자세한
 * 글을 만든다(ADR 0094 결정 4, #689). 지역 이름은 지역 목록으로 붙이고, 목록에 없거나 아직 못 읽었으면 `지역 N곳`으로 센다.
 */
import type { OperatorCustomerChange } from '@/api/operator';
import { businessNumberText } from '@/app/(admin)/admin/_utils/operator-text';

/** code value id → 지역 이름이다. 모르면 null이다. */
export type AreaNameOf = (codeValueId: string) => string | null;
/** 등록한 사업장 id → 상호다. 이미 삭제했거나 상호를 모르는 사업장이면 null이다. */
export type BusinessLabelOf = (registeredBusinessId: string) => string | null;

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

export function changeTitleText(change: OperatorCustomerChange): string {
  switch (change.kind) {
    case 'business-registered':
      return '사업장 등록';
    case 'business-revoked':
      return '사업장 삭제';
    case 'area-changed':
      return '넣을 지역 바꾸기';
    case 'new-customer-dismissed':
      return '새 고객에서 빼기';
  }
}

function areasText(ids: readonly string[], nameOf: AreaNameOf): string {
  const names = ids.map(nameOf);
  if (names.every((name): name is string => name !== null)) return names.join(', ');
  return `지역 ${ids.length}곳`;
}

export function changeDetailText(
  change: OperatorCustomerChange,
  nameOf: AreaNameOf,
  labelOf: BusinessLabelOf
): string | null {
  if (change.kind === 'new-customer-dismissed') return null;
  const label = labelOf(change.registeredBusinessId);
  const number = businessNumberText(change.businessNumber);
  const business = label === null ? number : `${label} ${number}`;
  if (change.kind !== 'area-changed') return business;
  const parts = [business];
  if (change.addedCodeValueIds.length > 0) {
    parts.push(`추가: ${areasText(change.addedCodeValueIds, nameOf)}`);
  }
  if (change.removedCodeValueIds.length > 0) {
    parts.push(`빼기: ${areasText(change.removedCodeValueIds, nameOf)}`);
  }
  return parts.join(' · ');
}
