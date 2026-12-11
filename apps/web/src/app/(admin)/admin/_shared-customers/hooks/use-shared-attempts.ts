/**
 * @module 책임: 대상(고객 사업장 하나 또는 업체 하나)과 상대 고객 하나가 함께 넣은 공고 목록을 창이 열렸을 때만 읽는다(#707, #712). 줄마다
 * 미리 읽으면 상대 수만큼 묻는다.
 */
'use client';

import { useQuery } from '@tanstack/react-query';

import {
  operatorQueries,
  type OperatorSharedAttemptsSource,
  type OperatorSharedAttemptsV1Response
} from '@/api/operator';

export type SharedAttemptsState =
  | { readonly kind: 'reading' }
  | { readonly kind: 'failed'; readonly retry: () => void }
  | { readonly kind: 'ready'; readonly list: OperatorSharedAttemptsV1Response };

export function useSharedAttempts(input: {
  readonly source: OperatorSharedAttemptsSource;
  readonly counterpartWorkspaceId: string;
  readonly open: boolean;
}): SharedAttemptsState {
  const read = useQuery({
    ...operatorQueries.sharedAttempts(input.source, input.counterpartWorkspaceId),
    enabled: input.open
  });
  if (read.isError || read.data?.kind === 'not-found') {
    return { kind: 'failed', retry: () => void read.refetch() };
  }
  if (read.data === undefined) return { kind: 'reading' };
  return { kind: 'ready', list: read.data.response };
}
