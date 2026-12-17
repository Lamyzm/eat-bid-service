/**
 * @module 책임: 넣을 공고 목록에 즉시 반영(`useLiveRows`)을 꽂는다 — 바뀐 줄 id는 계정 범위 전체로 받고, 줄 몸과 값 칸은 지금 조건을 실은
 * 목록 읽기(`ids`)로만 받아 조건 안팎을 가른다.
 *
 * 바뀐 줄을 조건 없이 묻는 까닭: 조건을 실어 물으면 서버가 조건 밖 줄을 빼고 주어 `새 공고 N건 · 지금 조건 밖`을 말할 수 없다. 그래서 id는
 * 모두 받고, 조건을 실은 다시 읽기에서 빠진 id를 조건 밖으로 센다. 값은 조건 안 줄만 받으므로 장부에 남는 값도 화면에 보이는 값뿐이다.
 */
'use client';

import { queryOptions, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useRef } from 'react';

import {
  workBoardQueries,
  type PrivateWorkspaceScope,
  type WorkBoardConditions
} from '@/api/account';
import {
  useLiveRows,
  type ArrivalRead,
  type LiveRowKeying,
  type LiveRows
} from '@/capabilities/live-intake';

import { hasConditions } from '@/app/(workspace)/work/_utils/work-search';
import type { WorkRow } from '../utils/present-work-groups';
import type { WorkBoardResponse } from './use-work-board';

/** 즉시 반영이 다루는 줄이다. 조건 밖 줄은 몸 없이 id만 든다 — 끼우지 않고 머리에 건수만 알린다. */
export type LiveWorkRow =
  | { readonly kind: 'row'; readonly row: WorkRow }
  | { readonly kind: 'outside'; readonly auctionId: string };

const keyOf = (row: LiveWorkRow) => (row.kind === 'row' ? row.row.wire.auctionId : row.auctionId);

const closes = (row: LiveWorkRow) => (row.kind === 'row' ? (row.row.wire.closesAt ?? '~') : '~');

/** 서버 목록과 같은 마감 순이다. 마감을 모르는 줄(`~`)은 맨 끝이다 — localeCompare는 `~`를 숫자 앞에 두어 부호 단위로 견준다. */
function compare(left: LiveWorkRow, right: LiveWorkRow): number {
  const [a, b] = [closes(left), closes(right)];
  return (
    (a < b ? -1 : a > b ? 1 : 0) || keyOf(left).localeCompare(keyOf(right), 'en', { numeric: true })
  );
}

const KEYING: LiveRowKeying<LiveWorkRow> = {
  keyOf,
  compare,
  inScope: (row) => row.kind === 'row'
};

export interface WorkRowsInput {
  readonly scope: PrivateWorkspaceScope;
  readonly conditions: WorkBoardConditions;
  readonly response: WorkBoardResponse;
  /** 수집 표지가 말하는 활성 열린 공고 build와 읽은 시각. 표지를 못 읽었으면 null이다. */
  readonly buildId: string | null;
  readonly polledAt: string | null;
  readonly hold: boolean;
}

export function useWorkRows(input: WorkRowsInput): LiveRows<LiveWorkRow> {
  const { scope, conditions, response, buildId, polledAt, hold } = input;
  const queryClient = useQueryClient();
  // 바뀐 줄 읽기가 준 처음 보인 시각이다. 다시 읽기 응답에는 이 시각이 없어 여기 붙들었다가 줄에 붙인다.
  const arrivedAt = useRef(new Map<string, string | null>());

  const initialRows = useMemo<readonly LiveWorkRow[]>(
    () => response.rows.map((wire) => ({ kind: 'row', row: { wire, arrivedAt: null } })),
    [response]
  );

  const arrivals = useCallback(
    (since: string) =>
      queryOptions({
        queryKey: ['work-live-arrivals', scope.principalId, scope.workspaceId, since],
        queryFn: async (): Promise<ArrivalRead> => {
          const read = await queryClient.fetchQuery(workBoardQueries.arrivals(scope, since));
          if (read.kind === 'reload') return read;
          for (const entry of read.ids) arrivedAt.current.set(entry.auctionId, entry.arrivedAt);
          return { ...read, ids: read.ids.map((entry) => entry.auctionId) };
        }
      }),
    [queryClient, scope]
  );

  const rowsByIds = useCallback(
    (ids: readonly string[]) =>
      queryOptions({
        queryKey: ['work-live-rows', scope.principalId, scope.workspaceId, conditions, [...ids]],
        queryFn: async (): Promise<readonly LiveWorkRow[]> => {
          const read = await queryClient.fetchQuery(
            workBoardQueries.reread(scope, conditions, ids)
          );
          // 권한 없음은 빈 목록이 아니다. 받은 id 전부를 조건 밖으로 세지 않게 실패로 두어 다음 표지에서 다시 받는다.
          if (read.kind !== 'board') throw new Error('바뀐 줄 다시 읽기 권한 없음');
          const found = new Map(read.response.rows.map((wire) => [wire.auctionId, wire]));
          // 다시 읽기에서 빠진 id는 조건 밖이거나 그 사이 마감·취소된 공고다. 걸어 둔 조건이 없으면 조건 밖일 수 없으므로 셈하지 않고 버린다.
          // 조건이 있을 때는 둘을 가를 길이 없어 조건 밖으로 센다(조건 없이 한 번 더 읽으면 값 장부에 남지 않을 값까지 받는다).
          const filtered = hasConditions(conditions);
          return ids.flatMap((id): LiveWorkRow[] => {
            const wire = found.get(id);
            if (wire === undefined) return filtered ? [{ kind: 'outside', auctionId: id }] : [];
            return [{ kind: 'row', row: { wire, arrivedAt: arrivedAt.current.get(id) ?? null } }];
          });
        }
      }),
    [conditions, queryClient, scope]
  );

  return useLiveRows({ initialRows, buildId, polledAt, arrivals, rowsByIds, keying: KEYING, hold });
}
