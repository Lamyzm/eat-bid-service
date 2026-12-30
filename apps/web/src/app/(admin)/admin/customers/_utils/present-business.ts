/** @module 책임: 사업장 하나에서 운영자가 살펴볼 것(투찰 기록·eaT 업체·같은 사업자번호)을 목록과 고객 한 명 화면이 같은 말로 고른다. */
import type { OperatorCustomerListBusiness } from '@/api/operator';

export interface BusinessFlag {
  readonly text: string;
  /** `caution`은 값이 나가지 않는 까닭, `same`은 다른 고객도 등록한 번호다. */
  readonly kind: 'caution' | 'same';
}

/** 사업장에서 살펴볼 것이다. 같은 번호를 등록한 고객이 이 화면에 있으면 이름으로, 없으면 고객 번호로 짚는다. */
export function businessFlagsOf(
  business: Pick<OperatorCustomerListBusiness, 'status' | 'sameNumberWorkspaceIds'>,
  nameOfWorkspace: (workspaceId: string) => string | null
): readonly BusinessFlag[] {
  const flags: BusinessFlag[] = [];
  if (business.status === 'unobserved') flags.push({ kind: 'caution', text: '투찰 기록 못 찾음' });
  if (business.status === 'conflict') flags.push({ kind: 'caution', text: 'eaT 업체가 둘' });
  const [first, ...others] = business.sameNumberWorkspaceIds;
  if (first !== undefined) {
    const name = nameOfWorkspace(first) ?? `고객 ${first}`;
    flags.push({
      kind: 'same',
      text: others.length === 0 ? `${name}도 등록` : `${name} 외 ${others.length}명도 등록`
    });
  }
  return flags;
}
