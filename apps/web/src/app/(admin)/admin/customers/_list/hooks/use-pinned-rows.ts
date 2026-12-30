/** @module 책임: 이 화면에서 연장한 고객의 자리를 기억해, 같은 거르기·정렬·검색어·쪽을 보는 동안 목록 줄을 그 자리에 둔다. */
'use client';

import { useState } from 'react';

import type { OperatorCustomerSummary } from '@/api/operator';

import { placeRows, type PinnedRow } from '../utils/pinned-rows';

const NONE: ReadonlyMap<string, PinnedRow> = new Map();

/** `viewKey`는 보는 조건이다. 조건이 바뀌면 기억한 자리는 뜻을 잃어 서버 차례로 돌아간다. */
export function usePinnedRows(viewKey: string, items: readonly OperatorCustomerSummary[]) {
  const [state, setState] = useState({ viewKey, pins: NONE });
  const pins = state.viewKey === viewKey ? state.pins : NONE;
  const rows = placeRows(items, pins);

  const pin = (entries: readonly { workspaceId: string; held: OperatorCustomerSummary | null }[]) =>
    setState((previous) => {
      const next = new Map(previous.viewKey === viewKey ? previous.pins : NONE);
      for (const { workspaceId, held } of entries) {
        const index =
          next.get(workspaceId)?.index ?? rows.findIndex((row) => row.workspaceId === workspaceId);
        if (index >= 0) next.set(workspaceId, { index, held });
      }
      return { viewKey, pins: next };
    });

  return { rows, pin };
}
