/**
 * @module 책임: 오늘 수집 한 갈래(새 공고·개찰 결과)의 읽기를 모은다 — 쪽으로 펼친 줄, 표지 시점의 전체 응답(머리 숫자·회차 띠·시도
 * 건수), 활성 build가 바뀌면 그 시점 첫 쪽에서 아직 없는 줄만 골라 즉시 반영 틀(`useLiveRows`)에 넘기기, 회차 펼치기(web redesign 05 §5.5).
 *
 * 오늘 수집 읽기는 계정과 무관한 공개 사실이고 줄에 값 칸이 없어 값 장부를 거칠 일이 없다(02 §2.3 ②의 `ids=` 다시 읽기가 지키는 것).
 * 그래서 바뀐 줄 전용 operation 없이 표지 시점 첫 쪽(`todayAt`)을 한 번 읽어, 지금 목록에 없는 줄을 들어온 줄로 삼는다.
 */
'use client';

import {
  keepPreviousData,
  queryOptions,
  useInfiniteQuery,
  useQuery,
  useQueryClient
} from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef } from 'react';

import { intakeQueries, type IntakeTodayKind, type IntakeTodayV1Response } from '@/api/intake';
import { useLiveRows, type ArrivalRead, type LiveRows } from '@/capabilities/live-intake';

import { todayKeying, todayRowKey } from '../utils/present-today-lists';
import { useRunExpansions, type RunExpansions } from './use-run-expansions';

type TodayRow = IntakeTodayV1Response['rows'][number];

export interface TodayLaneInput<Row extends TodayRow> {
  readonly kind: IntakeTodayKind;
  readonly sido: string | null;
  /** 서버가 처음 읽은 전체 응답(시도 거름 없음). 표지를 읽기 전 머리·띠·지도가 이것으로 선다. */
  readonly initial: IntakeTodayV1Response;
  readonly rowsOf: (response: IntakeTodayV1Response) => readonly Row[];
  /** 이 갈래가 읽는 활성 build. 표지를 못 읽었으면 null이다. */
  readonly buildId: string | null;
  /** 표지 시점 `<활성 build>:<마지막 발행 회차>`. 회차가 끝나면 build 전이라도 띠가 새로 선다. */
  readonly mark: string | null;
  readonly polledAt: string | null;
  readonly hold: boolean;
}

export interface TodayLane<Row> extends RunExpansions<Row> {
  /** 시도 거름 없는 가장 새 응답. 머리 숫자·회차 띠·시도 건수가 이것을 읽는다. */
  readonly overview: IntakeTodayV1Response;
  readonly live: LiveRows<Row>;
  /** 다음 쪽(더 이른 회차들)이 있으면 받기, 없으면 null이다. */
  readonly more: { readonly loading: boolean; readonly load: () => void } | null;
}

export function useTodayLane<Row extends TodayRow>(input: TodayLaneInput<Row>): TodayLane<Row> {
  const { kind, sido, initial, rowsOf, buildId, mark, polledAt, hold } = input;
  const queryClient = useQueryClient();

  const list = useInfiniteQuery(intakeQueries.today(kind, sido));
  const pages = list.data?.pages;
  const initialRows = useMemo(() => (pages ?? []).flatMap(rowsOf), [pages, rowsOf]);

  const latest = useQuery({
    ...intakeQueries.todayAt(kind, null, mark ?? 'first'),
    enabled: mark !== null,
    placeholderData: keepPreviousData
  });
  const overview = latest.data ?? initial;

  // 받기 함수는 build가 바뀔 때 한 번 불린다. 그때의 표지 시점·build·지금 목록을 ref로 읽어, 바뀐 조건마다 함수를 새로 만들지 않는다.
  const markRef = useRef(mark);
  const buildRef = useRef(buildId);
  // 즉시 반영 틀의 받기 effect보다 먼저 선언해 같은 커밋에서 먼저 돈다 — 받기가 이번 표지 시점을 읽는다.
  useEffect(() => {
    markRef.current = mark;
    buildRef.current = buildId;
  }, [buildId, mark]);
  const known = useRef<ReadonlySet<string>>(new Set());
  const received = useRef(new Map<string, Row>());

  const arrivals = useCallback(
    (since: string) =>
      queryOptions({
        queryKey: ['intake-today-live', kind, sido, since, markRef.current] as const,
        queryFn: async (): Promise<ArrivalRead> => {
          const response = await queryClient.fetchQuery(
            intakeQueries.todayAt(kind, sido, markRef.current ?? 'first')
          );
          const fresh = rowsOf(response).filter((row) => !known.current.has(todayRowKey(row)));
          for (const row of fresh) received.current.set(todayRowKey(row), row);
          return {
            kind: 'rows',
            ids: fresh.map(todayRowKey),
            throughBuildId: buildRef.current ?? since,
            asOf: response.meta.asOf
          };
        },
      }),
    [kind, queryClient, rowsOf, sido]
  );

  const rowsByIds = useCallback(
    (ids: readonly string[]) =>
      queryOptions({
        queryKey: ['intake-today-live-rows', kind, sido, [...ids]] as const,
        queryFn: (): readonly Row[] =>
          ids.flatMap((id) => {
            const row = received.current.get(id);
            return row === undefined ? [] : [row];
          }),
      }),
    [kind, sido]
  );

  const keying = useMemo(() => todayKeying<Row>(), []);
  const live = useLiveRows({ initialRows, buildId, polledAt, arrivals, rowsByIds, keying, hold });
  // 받기는 표지를 받은 뒤 비동기로 돌므로 그때는 이 effect가 이미 지금 목록을 적어 두었다.
  useEffect(() => {
    known.current = new Set([...live.rows, ...live.queue].map(todayRowKey));
  }, [live.rows, live.queue]);

  const runs = useRunExpansions(kind, sido, rowsOf);
  return {
    ...runs,
    overview,
    live,
    more: list.hasNextPage
      ? { loading: list.isFetchingNextPage, load: () => void list.fetchNextPage() }
      : null
  };
}
