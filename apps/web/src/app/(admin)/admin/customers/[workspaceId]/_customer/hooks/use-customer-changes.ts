/**
 * @module 책임: 고객 한 명의 계정 쪽 변경 기록과 새 고객 판정을 읽어 읽는 중·실패·없음·기록 넷 가운데 한 상태로 돌려준다(#689).
 * 변경 이력 판과 `새 고객에서 빼기` 자리가 같은 캐시를 나눈다. 이 읽기가 실패해도 고객 화면은 선다 — 변경 이력 판만 실패를 말한다.
 */
'use client';

import { useQuery } from '@tanstack/react-query';

import { operatorQueries, type OperatorCustomerChangesV1Response } from '@/api/operator';

export type CustomerChangesState =
  | { readonly kind: 'reading' }
  | { readonly kind: 'failed'; readonly retry: () => void }
  | { readonly kind: 'ready'; readonly changes: OperatorCustomerChangesV1Response };

export function useCustomerChanges(workspaceId: string): CustomerChangesState {
  const read = useQuery(operatorQueries.customerChanges(workspaceId));
  // 고객 화면이 이미 그 고객을 읽었으므로 404는 그 사이 사라진 경우다. 실패와 같이 다시 읽기를 준다.
  if (read.isError || read.data?.kind === 'not-found') {
    return { kind: 'failed', retry: () => void read.refetch() };
  }
  if (read.data === undefined) return { kind: 'reading' };
  return { kind: 'ready', changes: read.data.response };
}
