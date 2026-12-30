/**
 * @module 책임: 고객 이력의 세 읽기를 한 목록으로 묶는다 — 화면이 이미 받은 이용권·칸 수 기록과, 브라우저가 따로 읽는 계정 쪽 기록·지역 이름
 * (#689). 계정 쪽 기록을 못 읽어도 나머지 줄은 그대로 보인다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';

import type {
  OperatorAccountPass,
  OperatorBusinessSlotChange,
  OperatorCustomerBusiness
} from '@/api/operator';
import { useAreaCatalog } from '@/app/(admin)/admin/customers/[workspaceId]/_business-area/hooks/use-area-catalog';
import { areaNameLookup } from '@/app/(admin)/admin/customers/[workspaceId]/_business-area/utils/present-area';

import { useCustomerChanges } from '@/app/(admin)/admin/customers/[workspaceId]/_hooks/use-customer-changes';
import { historyEntriesOf, type HistoryEntry } from '../utils/present-history';

export interface AccountHistoryState {
  /** 계정 쪽 기록을 아직 읽는 중이다. 먼저 온 줄만 보이면 나중에 온 줄이 그 사이로 끼어들어 읽던 자리가 밀린다. */
  readonly reading: boolean;
  readonly entries: readonly HistoryEntry[];
  /** 계정 쪽 기록만 못 읽었을 때 다시 읽는 길이다. */
  readonly retry: (() => void) | null;
}

export function useAccountHistory(input: {
  readonly workspaceId: string;
  readonly board: OperatorAccountPass;
  readonly slotChanges: readonly OperatorBusinessSlotChange[];
  readonly businesses: readonly OperatorCustomerBusiness[];
  readonly today: Temporal.PlainDate;
}): AccountHistoryState {
  const read = useCustomerChanges(input.workspaceId);
  const accountChanges = read.kind === 'ready' ? read.changes.items : [];
  // 지역 이름은 지역을 바꾼 줄이 있을 때만 읽는다.
  const catalog = useAreaCatalog(accountChanges.some((change) => change.kind === 'area-changed'));
  const labels = new Map(
    input.businesses.map((business) => [business.registeredBusinessId, business.label])
  );
  return {
    reading: read.kind === 'reading',
    entries: historyEntriesOf({
      board: input.board,
      slotChanges: input.slotChanges,
      accountChanges,
      areaNameOf: areaNameLookup(catalog.kind === 'ready' ? catalog.groups : []),
      businessLabelOf: (registeredBusinessId) => labels.get(registeredBusinessId) ?? null,
      today: input.today
    }),
    retry: read.kind === 'failed' ? read.retry : null
  };
}
