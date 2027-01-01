/** @module 책임: 통화하려고 담은 업체 목록을 브라우저가 직접 읽어 화면이 고를 상태 하나로 돌려준다. 탭의 수, 목록, 업체 찾기의 `담김`이 같은 답을 쓴다(#1689). */
'use client';

import { useQuery } from '@tanstack/react-query';

import { operatorCallQueries, type OperatorCallListV1Response } from '@/api/operator-calls';

export type CallListState =
  | { readonly kind: 'reading' }
  | { readonly kind: 'failed'; readonly retrying: boolean; readonly retry: () => void }
  | { readonly kind: 'forbidden' }
  | {
      readonly kind: 'ready';
      readonly response: OperatorCallListV1Response;
      /** 마지막으로 다시 읽은 것이 실패했다. 다른 담당자가 그사이 맡거나 통화를 시작했을 수 있다. */
      readonly behind: boolean;
      /** 마지막으로 읽었거나 읽다 실패한 때다. 이 값이 바뀌면 그사이 다시 읽은 것이다. */
      readonly readAt: number;
    };

export function useCallList(): CallListState {
  const query = useQuery(operatorCallQueries.list());
  const read = query.data;
  // 읽어 둔 목록이 있으면 다시 읽다 실패해도 그대로 둔다.
  if (read === undefined) {
    // 실패한 뒤의 다시 읽기를 처음 읽는 것으로 보지 않는다. 30초마다 화면이 통째로 뼈대로 바뀌고 누르던 자리를 잃는다.
    return query.errorUpdateCount === 0
      ? { kind: 'reading' }
      : { kind: 'failed', retrying: query.isFetching, retry: () => void query.refetch() };
  }
  return read.kind === 'list'
    ? {
        kind: 'ready',
        response: read.response,
        behind: query.isError,
        readAt: Math.max(query.dataUpdatedAt, query.errorUpdatedAt)
      }
    : read;
}
