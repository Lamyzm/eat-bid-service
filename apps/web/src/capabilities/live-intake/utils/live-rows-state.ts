/**
 * @module 책임: 즉시 반영 목록의 상태 전이(받은 줄 기다리기·끼우기·다시 읽기 배너·화면이 새로 읽은 목록으로 되돌리기)를 순수 reducer로 소유한다.
 *
 * 받는 일(네트워크)과 끼우는 일(이 reducer)을 나눈다. 멈춤과 "목록을 읽는 중"은 끼우는 때만 미루고 받기는 막지 않는다(02 §2.4).
 */
import { enqueueRows, mergeRows, splitArrivals, type LiveRowKeying } from './merge-rows';
import type { ArrivalBatch } from './present-intake';

export interface LiveRowsState<Row> {
  /** 화면이 서버에서 처음 읽어 준 목록. 이것이 바뀌면(조건 바꿈·다시 읽기) 쌓은 것을 모두 버린다. */
  readonly source: readonly Row[];
  /** 지금 보이는 줄. */
  readonly rows: readonly Row[];
  /** 받았지만 아직 끼우지 않은 줄(조건 안). */
  readonly queue: readonly Row[];
  /** 받았지만 지금 조건 밖이라 끼우지 않는 줄의 key. */
  readonly outsideKeys: readonly string[];
  /** 바뀐 줄이 너무 많거나 비교할 build가 지워져 서버가 `reload`를 돌려줬다. 목록을 갈아엎지 않고 배너만 띄운다. */
  readonly reload: boolean;
  /** 마지막으로 받은 묶음. 머리의 건수 문장이 이것을 센다. */
  readonly batch: ArrivalBatch | null;
  /** 마지막으로 끼운 줄. 강조가 이 줄에만 한 번 돈다. */
  readonly flash: { readonly id: number; readonly keys: readonly string[] } | null;
  /** 사용자가 `맨 위로`·다시 켜기로 끼웠을 때 초점이 갈 줄. 자동 반영은 초점을 옮기지 않으므로 비운다. */
  readonly focus: { readonly id: number; readonly key: string } | null;
}

export type LiveRowsAction<Row> =
  | { readonly type: 'reset'; readonly source: readonly Row[] }
  | { readonly type: 'received'; readonly rows: readonly Row[]; readonly asOf: string }
  | { readonly type: 'reload' }
  | { readonly type: 'release'; readonly moveFocus: boolean };

export function initialLiveRows<Row>(source: readonly Row[]): LiveRowsState<Row> {
  return {
    source,
    rows: source,
    queue: [],
    outsideKeys: [],
    reload: false,
    batch: null,
    flash: null,
    focus: null
  };
}

export function liveRowsReducer<Row>(keying: LiveRowKeying<Row>) {
  return (state: LiveRowsState<Row>, action: LiveRowsAction<Row>): LiveRowsState<Row> => {
    switch (action.type) {
      case 'reset':
        return initialLiveRows(action.source);
      case 'received': {
        const arrivals = splitArrivals(action.rows, keying);
        const outside = new Set(state.outsideKeys);
        for (const row of arrivals.outOfScope) outside.add(keying.keyOf(row));
        return {
          ...state,
          queue: enqueueRows(state.queue, arrivals.inScope, keying),
          outsideKeys: [...outside],
          batch: {
            id: (state.batch?.id ?? 0) + 1,
            count: arrivals.inScope.length,
            asOf: action.asOf
          }
        };
      }
      case 'reload':
        return { ...state, reload: true };
      case 'release': {
        if (state.queue.length === 0) return state;
        const merged = mergeRows(state.rows, state.queue, keying);
        const flashId = (state.flash?.id ?? 0) + 1;
        return {
          ...state,
          rows: merged.rows,
          queue: [],
          flash: { id: flashId, keys: merged.insertedKeys },
          focus:
            action.moveFocus && merged.firstKey !== null
              ? { id: flashId, key: merged.firstKey }
              : state.focus
        };
      }
    }
  };
}
