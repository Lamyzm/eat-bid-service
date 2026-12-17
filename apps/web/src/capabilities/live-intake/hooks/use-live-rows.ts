/**
 * @module 책임: 화면이 읽는 활성 mart build가 바뀌면 화면이 준 queryOptions로 바뀐 줄 id를 받고, 그 id로 목록 읽기를 다시 불러 줄을
 * 쌓는다. 붙들지 않을 때는 곧바로 끼우고, 붙들 때(멈춤·목록을 읽는 중)는 기다리게 한다(ADR 0121, web redesign 02 §2.3·§2.4).
 *
 * 바뀐 줄 응답은 id만 싣는다. 값 칸은 값 장부 기록(사용자가 본 값, ADR 0062)을 남기는 목록 읽기를 거쳐야 하므로 줄 몸은 반드시
 * 화면의 `rowsByIds`(목록 operation의 `ids=`)로 받는다 — 값이 장부 밖으로 새는 길을 만들지 않는다.
 */
import { useQueryClient, type FetchQueryOptions, type QueryKey } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';

import type { LiveRowKeying } from '../utils/merge-rows';
import { initialLiveRows, liveRowsReducer, type LiveRowsState } from '../utils/live-rows-state';

/** 바뀐 줄 읽기의 공통 꼴(02 §2.3 ②). 화면마다 operation은 다르지만 응답은 이 두 갈래다. */
export type ArrivalRead =
  | {
      readonly kind: 'rows';
      readonly ids: readonly string[];
      readonly throughBuildId: string;
      readonly asOf: string;
    }
  | { readonly kind: 'reload'; readonly asOf: string };

export interface LiveRowsInput<
  Row,
  ArrivalKey extends QueryKey = QueryKey,
  RowsKey extends QueryKey = QueryKey
> {
  /** 화면이 서버에서 처음 읽은 목록. 다른 배열이 오면(조건 바꿈·다시 읽기) 쌓은 것을 버리고 이것으로 돌아간다. */
  readonly initialRows: readonly Row[];
  /** 이 화면이 읽는 활성 build(`visible.openAuctionBuildId` 또는 `roundSummaryBuildId`). 표지를 못 읽으면 `null`이다. */
  readonly buildId: string | null;
  /** 표지를 읽은 시각. 받기가 실패했을 때 다음 표지에서 다시 시도하는 신호다. */
  readonly polledAt: string | null;
  readonly arrivals: (
    sinceBuildId: string
  ) => FetchQueryOptions<ArrivalRead, Error, ArrivalRead, ArrivalKey>;
  readonly rowsByIds: (
    ids: readonly string[]
  ) => FetchQueryOptions<readonly Row[], Error, readonly Row[], RowsKey>;
  readonly keying: LiveRowKeying<Row>;
  /** 멈췄거나 사용자가 목록을 읽는 중이면 `true`다. 받은 줄은 기다리고 화면에 끼우지 않는다. */
  readonly hold: boolean;
}

export interface LiveRows<Row> extends LiveRowsState<Row> {
  /** 기다리는 줄을 끼우고 초점을 그중 가장 위 줄로 옮긴다(`맨 위로`·다시 켜기). */
  readonly release: () => void;
}

export function useLiveRows<Row, ArrivalKey extends QueryKey, RowsKey extends QueryKey>(
  input: LiveRowsInput<Row, ArrivalKey, RowsKey>
): LiveRows<Row> {
  const { initialRows, buildId, polledAt, arrivals, rowsByIds, keying, hold } = input;
  const queryClient = useQueryClient();
  const reducer = useMemo(() => liveRowsReducer(keying), [keying]);
  const [state, dispatch] = useReducer(reducer, initialRows, initialLiveRows);

  // 비교 기준 build. 처음 본 build가 화면이 처음 읽은 목록의 build라고 본다. 받기를 마치면 응답의 `throughBuildId`로 옮긴다.
  const since = useRef<string | null>(null);
  const latest = useRef<string | null>(null);
  const busy = useRef(false);
  const source = useRef(initialRows);
  // 받기는 비동기 끝에서 붙듦 여부를 읽는다. 받는 사이 사용자가 내려 읽기 시작했으면 그때의 값을 따라야 한다.
  const holding = useRef(hold);
  useEffect(() => {
    holding.current = hold;
  }, [hold]);

  if (state.source !== initialRows) {
    // 렌더 중 되돌리기: 화면이 새 목록을 주면 같은 렌더에서 옛 줄을 버린다(effect로 미루면 한 번 옛 줄이 그려진다).
    dispatch({ type: 'reset', source: initialRows });
  }

  useEffect(() => {
    latest.current = buildId;
    // 표지를 아직 못 읽었으면 견줄 build가 없다.
    if (buildId === null || polledAt === null) return;
    // 새로 읽은 목록(조건 바꿈·다시 읽기)은 지금 build 언저리의 사실이다. 그 사이에 들어온 줄은 목록 읽기가 이미 담았다고 본다.
    if (since.current === null || source.current !== initialRows) {
      source.current = initialRows;
      since.current = buildId;
      return;
    }
    if (busy.current || since.current === buildId) return;
    busy.current = true;
    void (async () => {
      try {
        // 받는 사이에 build가 또 바뀌면 끝까지 따라간다. 한 번 받기가 실패하면 멈추고 다음 표지(`polledAt`)에서 다시 시도한다.
        while (
          latest.current !== null &&
          since.current !== null &&
          since.current !== latest.current
        ) {
          const target = latest.current;
          const read = await queryClient.fetchQuery(arrivals(since.current));
          if (read.kind === 'reload') {
            dispatch({ type: 'reload' });
            since.current = target;
            continue;
          }
          if (read.ids.length > 0) {
            const rows = await queryClient.fetchQuery(rowsByIds(read.ids));
            dispatch({ type: 'received', rows, asOf: read.asOf });
            // 붙들지 않으면 같은 렌더에서 끼운다. 대기열을 거쳐 다음 렌더의 effect에서 끼우면, 느린 기기에서 그 사이 프레임에
            // `새 공고 N건 · 맨 위로` 칩이 한 번 깜빡이고 머리 높이가 고정이 아닌 자리에서는 쪽이 흔들린다(#1086). 두 dispatch는
            // 같은 작업 안이라 React가 한 렌더로 묶는다.
            if (!holding.current) dispatch({ type: 'release', moveFocus: false });
          }
          since.current = read.throughBuildId;
        }
      } catch {
        // 받지 못한 줄은 지금 목록을 지우지 않는다. 비교 기준이 그대로라 다음 표지에서 같은 구간을 다시 받는다.
      } finally {
        busy.current = false;
      }
    })();
  }, [arrivals, buildId, initialRows, polledAt, queryClient, rowsByIds]);

  useEffect(() => {
    if (!hold && state.queue.length > 0) dispatch({ type: 'release', moveFocus: false });
  }, [hold, state.queue]);

  const release = useCallback(() => dispatch({ type: 'release', moveFocus: true }), []);
  return { ...state, release };
}
