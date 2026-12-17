/**
 * @module 책임: 오늘 수집 칸에서 `이 회차 N건`을 누른 회차의 줄을 쪽마다 받아 회차별로 쌓는다. 시도 거름이 바뀌면 펼친 것을 버린다 —
 * 그 회차 줄 수(`이 회차 N건`)가 거름 안 수라 거름이 바뀌면 다른 줄이다.
 */
'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';

import { intakeQueries, type IntakeTodayKind, type IntakeTodayV1Response } from '@/api/intake';

import type { RunExpansion } from '../utils/present-today-lists';

const EMPTY: ReadonlyMap<string, never> = new Map<string, never>();

export interface RunExpansions<Row> {
  readonly expansions: ReadonlyMap<string, RunExpansion<Row>>;
  readonly expand: (runId: string) => void;
}

export function useRunExpansions<Row>(
  kind: IntakeTodayKind,
  sido: string | null,
  rowsOf: (response: IntakeTodayV1Response) => readonly Row[]
): RunExpansions<Row> {
  const queryClient = useQueryClient();
  const [state, setState] = useState<{
    readonly sido: string | null;
    readonly runs: ReadonlyMap<string, RunExpansion<Row>>;
  }>({ sido, runs: new Map() });
  // 렌더 중 되돌리기: 거름이 바뀐 렌더에서 옛 회차 줄을 그리지 않는다.
  const runs = state.sido === sido ? state.runs : EMPTY;
  if (state.sido !== sido) setState({ sido, runs: EMPTY });

  const expand = useCallback(
    (runId: string) => {
      const current = runs.get(runId);
      if (current?.loading === true || current?.nextCursor === null) return;
      const cursor = current?.nextCursor ?? null;
      const update = (next: RunExpansion<Row>) =>
        setState((previous) =>
          previous.sido === sido
            ? { sido, runs: new Map(previous.runs).set(runId, next) }
            : previous
        );
      update({ rows: current?.rows ?? [], nextCursor: cursor, loading: true });
      void queryClient
        .fetchQuery(intakeQueries.todayRunPage(kind, sido, runId, cursor))
        .then((response) =>
          update({
            rows: [...(current?.rows ?? []), ...rowsOf(response)],
            nextCursor: response.nextCursor,
            loading: false
          })
        )
        // 받지 못하면 더 보기 줄을 그대로 둔다. 다시 누르면 같은 쪽을 다시 받는다.
        .catch(() => update({ rows: current?.rows ?? [], nextCursor: cursor, loading: false }));
    },
    [kind, queryClient, rowsOf, runs, sido]
  );

  return { expansions: runs, expand };
}
