/**
 * @module 책임: 결과 `내 공고` 목록에 즉시 반영(`useLiveRows`)을 꽂는다 — 바뀐 줄 키(공고 × 사업장)는 달·사업장 조건으로 받고, 줄 몸은
 * 결과 칩까지 실은 장부 다시 읽기(`ids`)로만 받아 칩 안팎을 가른다.
 *
 * 결과 탭의 바뀐 줄은 새 줄보다 `명단 대기 → 결과`로 바뀐 줄이 대부분이다. 같은 키의 줄을 바꿔 끼우므로 줄 정체성은 공고 id 하나가
 * 아니라 `<공고 id>-<사업장 id>`다.
 */
'use client';

import type { MyAuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';
import { queryOptions, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useRef } from 'react';

import {
  myResultsQueries,
  type MyLedgerConditions,
  type PrivateWorkspaceScope
} from '@/api/account';
import {
  useLiveRows,
  type ArrivalRead,
  type LiveRowKeying,
  type LiveRows
} from '@/capabilities/live-intake';

import { compareLedgerRows } from '../utils/present-auction';

/** 즉시 반영이 다루는 줄이다. 결과 칩 밖이 된 줄은 몸 없이 키만 든다 — 끼우지 않고 머리에 건수만 알린다. */
export type LiveLedgerRow =
  | {
      readonly kind: 'row';
      readonly wire: MyAuctionLedgerRowWire;
      readonly arrivedAt: string | null;
    }
  | { readonly kind: 'outside'; readonly key: string };

export const ledgerKeyOf = (row: { readonly auctionId: string; readonly businessId: string }) =>
  `${row.auctionId}-${row.businessId}`;

const keyOf = (row: LiveLedgerRow) => (row.kind === 'row' ? ledgerKeyOf(row.wire) : row.key);

export interface LedgerRowsInput {
  readonly scope: PrivateWorkspaceScope;
  readonly conditions: MyLedgerConditions;
  readonly rows: readonly MyAuctionLedgerRowWire[];
  /** 사업장 차례다. 같은 공고 안 사업장 줄 순서를 서버 장부와 같게 둔다. */
  readonly businessOrder: ReadonlyMap<string, number>;
  /** 수집 표지가 말하는 활성 회차 요약 build와 읽은 시각. 표지를 못 읽었으면 null이다. */
  readonly buildId: string | null;
  readonly polledAt: string | null;
  readonly hold: boolean;
}

export function useLedgerRows(input: LedgerRowsInput): LiveRows<LiveLedgerRow> {
  const { scope, conditions, rows, businessOrder, buildId, polledAt, hold } = input;
  const queryClient = useQueryClient();
  // 바뀐 줄 읽기가 준 결과가 처음 보인 시각이다. 다시 읽기 응답에는 이 시각이 없어 여기 붙들었다가 줄에 붙인다.
  const arrivedAt = useRef(new Map<string, string | null>());

  const keying = useMemo<LiveRowKeying<LiveLedgerRow>>(
    () => ({
      keyOf,
      // 칩 밖 줄은 끼우지 않으므로 자리를 견줄 일이 없다. 줄끼리만 서버 차례로 견준다.
      compare: (left, right) =>
        left.kind === 'row' && right.kind === 'row'
          ? compareLedgerRows(left.wire, right.wire, businessOrder)
          : 0,
      inScope: (row) => row.kind === 'row'
    }),
    [businessOrder]
  );

  const initialRows = useMemo<readonly LiveLedgerRow[]>(
    () => rows.map((wire) => ({ kind: 'row', wire, arrivedAt: null })),
    [rows]
  );

  const arrivals = useCallback(
    (since: string) =>
      queryOptions({
        queryKey: [
          'results-live-arrivals',
          scope.principalId,
          scope.workspaceId,
          conditions,
          since
        ],
        queryFn: async (): Promise<ArrivalRead> => {
          const read = await queryClient.fetchQuery(
            myResultsQueries.arrivals(scope, conditions, since)
          );
          if (read.kind === 'reload') return read;
          for (const entry of read.ids)
            arrivedAt.current.set(
              ledgerKeyOf({ auctionId: entry.auctionId, businessId: entry.businessId }),
              entry.arrivedAt
            );
          return { ...read, ids: read.ids.map((entry) => ledgerKeyOf(entry)) };
        }
      }),
    [conditions, queryClient, scope]
  );

  const rowsByIds = useCallback(
    (keys: readonly string[]) =>
      queryOptions({
        queryKey: [
          'results-live-rows',
          scope.principalId,
          scope.workspaceId,
          conditions,
          [...keys]
        ],
        queryFn: async (): Promise<readonly LiveLedgerRow[]> => {
          const auctionIds = [...new Set(keys.map((key) => key.split('-')[0] ?? ''))];
          const read = await queryClient.fetchQuery(
            myResultsQueries.reread(scope, conditions, auctionIds)
          );
          // 권한 없음은 빈 목록이 아니다. 받은 키 전부를 칩 밖으로 세지 않게 실패로 두어 다음 표지에서 다시 받는다.
          if (read.kind !== 'ledger') throw new Error('바뀐 줄 다시 읽기 권한 없음');
          const found = new Map(read.response.rows.map((wire) => [ledgerKeyOf(wire), wire]));
          // 다시 읽기에서 빠진 키는 결과 칩 밖으로 바뀐 줄이다. 칩을 걸지 않았으면 칩 밖일 수 없으므로 셈하지 않고 버린다.
          const filtered = conditions.result !== null;
          return keys.flatMap((key): LiveLedgerRow[] => {
            const wire = found.get(key);
            if (wire === undefined) return filtered ? [{ kind: 'outside', key }] : [];
            return [{ kind: 'row', wire, arrivedAt: arrivedAt.current.get(key) ?? null }];
          });
        }
      }),
    [conditions, queryClient, scope]
  );

  return useLiveRows({ initialRows, buildId, polledAt, arrivals, rowsByIds, keying, hold });
}
