/** @module 책임: 사업장 하나에서 운영자가 살펴볼 것(투찰 기록·eaT 업체·같은 사업자번호)을 목록과 고객 한 명 화면이 같은 말로 고른다. */
import type { OperatorBusinessStatus, OperatorSameNumberCustomer } from '@/api/operator';

export interface BusinessFlag {
  readonly text: string;
  /** `caution`은 운영자가 확인할 것, `same`은 다른 고객도 등록한 번호다. */
  readonly kind: 'caution' | 'same';
}

/** 이름은 물은 응답에만 실린다. 배포가 겹치는 동안의 옛 서버는 고객 번호만 준다. */
interface SameNumberSource {
  readonly sameNumberCustomers?: readonly OperatorSameNumberCustomer[] | undefined;
  readonly sameNumberWorkspaceIds?: readonly string[] | undefined;
}

export interface SameNumberName {
  readonly workspaceId: string;
  readonly text: string;
}

/**
 * 같은 번호를 등록한 고객을 부르는 말이다. 운영자가 붙인 이름이 없으면 고객 번호로 부른다. 상호로 대신하면 이 사업장의 상호와 같은 글이 되어 누구인지
 * 알 수 없다.
 */
export function sameNumberNamesOf({
  sameNumberCustomers,
  sameNumberWorkspaceIds = []
}: SameNumberSource): readonly SameNumberName[] {
  if (sameNumberCustomers === undefined) {
    return sameNumberWorkspaceIds.map((workspaceId) => ({
      workspaceId,
      text: `고객 ${workspaceId}`
    }));
  }
  return sameNumberCustomers.map(({ workspaceId, name }) => ({
    workspaceId,
    text: name.kind === 'operator' ? name.text : `고객 ${workspaceId}`
  }));
}

/** 사업장에서 살펴볼 것이다. */
export function businessFlagsOf(
  business: SameNumberSource & { readonly status: OperatorBusinessStatus }
): readonly BusinessFlag[] {
  const flags: BusinessFlag[] = [];
  if (business.status === 'unobserved') flags.push({ kind: 'caution', text: '투찰 기록 못 찾음' });
  if (business.status === 'conflict') flags.push({ kind: 'caution', text: 'eaT 업체가 둘' });
  const [first, ...others] = sameNumberNamesOf(business);
  if (first !== undefined) {
    flags.push({
      kind: 'same',
      text:
        others.length === 0 ? `${first.text}도 등록` : `${first.text} 외 ${others.length}명도 등록`
    });
  }
  return flags;
}
