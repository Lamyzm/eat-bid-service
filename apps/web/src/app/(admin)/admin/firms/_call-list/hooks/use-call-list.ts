/** @module 책임: 통화하려고 담은 업체 목록을 브라우저가 직접 읽어 화면이 고를 상태 하나로 돌려준다. 탭의 수, 목록, 업체 찾기의 `담김`이 같은 답을 쓴다(#1689). */
'use client';

import { useQuery } from '@tanstack/react-query';

import { operatorCallQueries, type OperatorCallListV1Response } from '@/api/operator-calls';

export type CallListState =
  | { readonly kind: 'reading' }
  | { readonly kind: 'failed'; readonly retry: () => void }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'ready'; readonly response: OperatorCallListV1Response };

export function useCallList(): CallListState {
  const query = useQuery(operatorCallQueries.list());
  const read = query.data;
  // 읽어 둔 목록이 있으면 다시 읽다 실패해도 그대로 둔다.
  if (read === undefined) {
    return query.isError
      ? { kind: 'failed', retry: () => void query.refetch() }
      : { kind: 'reading' };
  }
  return read.kind === 'list' ? { kind: 'ready', response: read.response } : read;
}
