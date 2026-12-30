/** @module 책임: 일괄 연장에 고른 고객을 들고, 거르기·정렬·검색어·쪽이 바뀌면 비운다. 화면에 없는 고객이 고른 채 남아 함께 연장되지 않게 한다. */
'use client';

import { useState } from 'react';

import type { OperatorCustomerSummary } from '@/api/operator';

const NONE: ReadonlyMap<string, OperatorCustomerSummary> = new Map();

/** `viewKey`는 보는 조건이다. 조건이 바뀐 뒤의 첫 그림부터 아무도 고르지 않은 상태다. */
export function useSelectedCustomers(viewKey: string) {
  const [state, setState] = useState({ viewKey, picked: NONE });
  const selected = state.viewKey === viewKey ? state.picked : NONE;

  const select = (customers: readonly OperatorCustomerSummary[], checked: boolean) =>
    setState((previous) => {
      const picked = new Map(previous.viewKey === viewKey ? previous.picked : NONE);
      for (const customer of customers) {
        if (checked) picked.set(customer.workspaceId, customer);
        else picked.delete(customer.workspaceId);
      }
      return { viewKey, picked };
    });
  const clear = () => setState({ viewKey, picked: NONE });

  return { selected, select, clear };
}
