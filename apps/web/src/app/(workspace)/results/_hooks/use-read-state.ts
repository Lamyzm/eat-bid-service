/** @module 책임: 결과 조회 하나를 칸이 고를 상태(받는 중·받음·실패)로 바꾼다. 화면을 연 뒤 사업장이 계정에서 빠졌으면 서버 화면을 다시 받게 한다. */
'use client';

import type { UseQueryResult } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';

import type { ReadState } from '../_utils/read-state';

type Forbidden = { readonly kind: 'forbidden' };

/** @param query 403을 `forbidden` 값으로 돌려주는 조회다. */
export function useReadState<Read extends { readonly kind: string }>(
  query: Pick<UseQueryResult<Read | Forbidden>, 'data' | 'isError' | 'isPlaceholderData'> & {
    /** 무한 조회의 `refetch`도 받는다. 돌려주는 값은 쓰지 않는다. */
    readonly refetch: () => unknown;
  }
): ReadState<Exclude<Read, Forbidden>> {
  const router = useRouter();
  const { data } = query;
  if (data === undefined)
    return query.isError
      ? { kind: 'failed', retry: () => void query.refetch() }
      : { kind: 'pending' };
  if (isForbidden(data)) return { kind: 'failed', retry: () => router.refresh() };
  return {
    kind: 'ready',
    value: data as Exclude<Read, Forbidden>,
    refreshing: query.isPlaceholderData
  };
}

function isForbidden(read: { readonly kind: string }): read is Forbidden {
  return read.kind === 'forbidden';
}
