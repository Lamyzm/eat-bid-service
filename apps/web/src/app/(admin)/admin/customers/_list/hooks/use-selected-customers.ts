/**
 * @module 책임: 일괄 연장에 고른 고객을 든다. 고객 번호만 들고 지금 보이는 줄에서 골라, 화면에 없는 고객이 고른 채 남아 함께 연장되지 않게 한다.
 */
'use client';

import type { OperatorCustomerSummary } from '@/api/operator';

import { isSelectable } from '../utils/present-row';
import { useViewState } from './use-view-state';

const NONE: ReadonlySet<string> = new Set();

/** `selected`는 보이는 차례이고, 값은 늘 지금 줄의 것이다. */
export function useSelectedCustomers(viewKey: string, rows: readonly OperatorCustomerSummary[]) {
  const [picked, update] = useViewState(viewKey, NONE);
  const select = (workspaceIds: readonly string[], checked: boolean) =>
    update((previous) => {
      const next = new Set(previous);
      for (const workspaceId of workspaceIds) {
        if (checked) next.add(workspaceId);
        else next.delete(workspaceId);
      }
      return next;
    });
  const selected = rows.filter((row) => isSelectable(row) && picked.has(row.workspaceId));
  return { selected, select };
}
