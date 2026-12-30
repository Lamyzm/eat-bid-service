/** @module 책임: 이 화면에서 연장한 고객의 자리를 기억해, 같은 거르기·정렬·검색어·쪽을 보는 동안 목록 줄을 그 자리에 둔다. */
'use client';

import type { OperatorCustomerSummary } from '@/api/operator';

import { placeRows, type PinnedRow } from '../utils/pinned-rows';
import { useViewState } from './use-view-state';

const NONE: ReadonlyMap<string, PinnedRow> = new Map();

/**
 * `viewKey`는 보는 조건이다. 조건이 바뀌면 기억한 자리는 뜻을 잃어 서버 차례로 돌아간다. `stale`은 새 목록을 기다리며 앞 조건의 줄을 보이는
 * 동안이다. 그때의 자리는 새 목록의 자리가 아니라 기억하지 않는다.
 */
export function usePinnedRows(
  viewKey: string,
  items: readonly OperatorCustomerSummary[],
  stale: boolean
) {
  const [pins, update] = useViewState(viewKey, NONE);
  const rows = placeRows(items, pins);

  const pin = (
    entries: readonly { workspaceId: string; held: OperatorCustomerSummary | null }[]
  ) => {
    if (stale) return;
    update((previous) => {
      const next = new Map(previous);
      for (const { workspaceId, held } of entries) {
        const index =
          next.get(workspaceId)?.index ?? rows.findIndex((row) => row.workspaceId === workspaceId);
        if (index >= 0) next.set(workspaceId, { index, held });
      }
      return next;
    });
  };

  return { rows, pin };
}
