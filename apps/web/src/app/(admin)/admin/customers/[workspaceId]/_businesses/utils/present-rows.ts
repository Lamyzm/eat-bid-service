/**
 * @module 책임: 새 고객 화면 사업장 표의 칸 글(넣을 지역, 함께 넣은 고객)과 펼친 줄을 정한다(admin-area §5). 두 칸은 늦게 오므로 읽는 중과 실패를 값과
 * 나눈다.
 */
import type { OperatorBusinessArea, OperatorCustomerBusiness } from '@/api/operator';
import { UNCOUNTABLE_TARGET_TEXT } from '@/app/(admin)/admin/_shared-customers/utils/present-shared';
import type { BusinessAreasState } from '@/app/(admin)/admin/customers/[workspaceId]/_business-area/hooks/use-business-areas';
import {
  areaSummary,
  sourceTag
} from '@/app/(admin)/admin/customers/[workspaceId]/_business-area/utils/present-area';
import { counterpartRowOf } from '@/app/(admin)/admin/customers/[workspaceId]/_shared-customers/utils/counterpart-row';
import type { SharedBusinessState } from '@/app/(admin)/admin/customers/[workspaceId]/_shared-customers/utils/shared-business';

import { areaUnset } from './present-tiles';

export type RowCell =
  | { readonly kind: 'reading' }
  | { readonly kind: 'failed' }
  | { readonly kind: 'empty'; readonly reason: string }
  | {
      readonly kind: 'ready';
      readonly text: string;
      /** 글이 잘려도 남겨야 하는 뒷말(`외 3곳`)이다. */
      readonly more: string | null;
      readonly note: string | null;
      readonly caution: boolean;
    };

/** 이 수까지는 첫 사업장을 펼친 채 연다. 많으면 표 전체를 먼저 훑는다. */
const OPEN_FIRST_UNTIL = 3;

export function areaCellOf(read: BusinessAreasState, registeredBusinessId: string): RowCell {
  if (read.kind !== 'ready') return { kind: read.kind };
  const area = read.areas.get(registeredBusinessId);
  if (area === undefined) return { kind: 'failed' };
  const { head, rest } = areaSummary(area.eligibilityAreas, read.index, 1);
  const source = sourceTag(area.source).text;
  const [first] = head;
  if (first === undefined) {
    return { kind: 'ready', text: source, more: null, note: null, caution: true };
  }
  return {
    kind: 'ready',
    text: first,
    more: rest.length === 0 ? null : `외 ${rest.length}곳`,
    note: source,
    caution: false
  };
}

/** 몇 곳과 겹치는지와 가장 많이 겹친 곳이다. 셀 수 없는 사업장은 0곳이 아니라 빈 칸이다. */
export function sharedCellOf(shared: SharedBusinessState): RowCell {
  if (shared.kind !== 'ready') return { kind: shared.kind };
  const { basis, counterparts, counterpartCount } = shared.business;
  if (basis === null) return { kind: 'empty', reason: UNCOUNTABLE_TARGET_TEXT };
  const [first] = counterparts;
  if (first === undefined) {
    return { kind: 'ready', text: '없음', more: null, note: null, caution: false };
  }
  const { name, ownPercent } = counterpartRowOf(first);
  return {
    kind: 'ready',
    text: `${counterpartCount}곳`,
    more: null,
    note: `${name} ${ownPercent}`,
    caution: false
  };
}

/**
 * 펼친 줄이다. `picked`가 undefined면 아직 누르지 않은 것이고 null이면 접은 것이다. 할 일의 `넣을 지역` 링크로 왔으면 지역을 정하지 않은 첫
 * 사업장을 펼친다.
 */
export function openRowOf(
  businesses: readonly OperatorCustomerBusiness[],
  picked: string | null | undefined,
  forArea: boolean,
  areas: ReadonlyMap<string, OperatorBusinessArea> | null
): string | null {
  if (picked !== undefined) return picked;
  const unset = forArea ? businesses.find((business) => areaUnset(business, areas)) : undefined;
  if (unset !== undefined) return unset.registeredBusinessId;
  return businesses.length <= OPEN_FIRST_UNTIL
    ? (businesses[0]?.registeredBusinessId ?? null)
    : null;
}
