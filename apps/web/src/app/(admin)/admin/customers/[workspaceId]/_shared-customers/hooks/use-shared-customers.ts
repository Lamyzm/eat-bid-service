/**
 * @module 책임: 고객 한 명의 사업장마다 함께 넣은 고객 판을 읽어 읽는 중·실패·판 셋 가운데 한 상태로 돌려준다(#707). 사업장 줄마다 같은 캐시를
 * 나눠 한 번만 묻는다. 이 읽기가 실패해도 고객 화면은 선다 — 그 줄만 실패를 말한다.
 */
'use client';

import { useQuery } from '@tanstack/react-query';

import { operatorQueries, type OperatorCustomerSharedCustomersV1Response } from '@/api/operator';

export type SharedCustomersState =
  | { readonly kind: 'reading' }
  | { readonly kind: 'failed'; readonly retry: () => void }
  | {
      readonly kind: 'ready';
      readonly board: OperatorCustomerSharedCustomersV1Response;
      /** 판을 읽은 뒤 등록한 사업장은 판에 없다. 그 줄은 다시 읽기를 준다. */
      readonly retry: () => void;
    };

export function useSharedCustomers(workspaceId: string): SharedCustomersState {
  const read = useQuery(operatorQueries.customerShared(workspaceId));
  // 고객 화면이 이미 그 고객을 읽었으므로 404는 그 사이 사라진 경우다. 실패와 같이 다시 읽기를 준다.
  if (read.isError || read.data?.kind === 'not-found') {
    return { kind: 'failed', retry: () => void read.refetch() };
  }
  if (read.data === undefined) return { kind: 'reading' };
  return { kind: 'ready', board: read.data.response, retry: () => void read.refetch() };
}
