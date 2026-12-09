/** @module 책임: 운영자 할 일 `지역 정할 사업장` 띠의 줄 말(이름·원인)을 만든다(#482, state-words §3.2 `area.unset`). */
import type { OperatorUnsetBusiness } from '@/api/operator';
import { businessNumberText } from '@/app/(admin)/admin/customers/_utils/present-customer';

/** eaT 상호, 없으면 사업자번호로 부른다. 번호만 보여도 운영자는 고객 화면에서 대조한다. */
export function unsetBusinessName(item: OperatorUnsetBusiness): string {
  return item.label ?? businessNumberText(item.businessNumber);
}

/**
 * 지역을 모르는 까닭이다. 명단에 없는 번호는 처음 들어오는 업체이거나 번호 오타라 운영자가 연락하며 확인한다. 고객 화면 `사업장` 판의 같은
 * 사실과 같은 말을 쓴다.
 */
export function unsetCauseText(supplier: OperatorUnsetBusiness['supplier']): string {
  switch (supplier) {
    case 'unobserved':
      return '투찰 기록에서 아직 못 찾음';
    case 'linked':
      return '최근 12개월 투찰 없음';
    case 'conflict':
      return 'eaT 업체가 둘';
  }
}

/**
 * 줄의 할 일이다. 업체가 둘이면 먼저 업체를 정해야 한다 — 정하고 나면 그 업체의 지난 투찰 지역이 앞서므로, 지역을 먼저 정하면 헛일이
 * 된다(state-words §3.2 `firm.ambiguous`).
 */
export function unsetAction(
  supplier: OperatorUnsetBusiness['supplier']
): 'pick-area' | 'settle-firm' {
  return supplier === 'conflict' ? 'settle-firm' : 'pick-area';
}
