/**
 * @module 책임: 업체 한 곳과 함께 넣은 고객 판을 읽어 읽는 중·실패·판 셋 가운데 한 상태로 돌려준다(#712). 판을 못 읽어도 업체 화면은 선다.
 */
'use client';

import { useQuery } from '@tanstack/react-query';

import { operatorQueries, type OperatorFirmSharedCustomersV1Response } from '@/api/operator';

export type FirmSharedState =
  | { readonly kind: 'reading' }
  | { readonly kind: 'failed'; readonly retry: () => void }
  | { readonly kind: 'ready'; readonly board: OperatorFirmSharedCustomersV1Response };

export function useFirmShared(supplierPartyId: string): FirmSharedState {
  const read = useQuery(operatorQueries.firmShared(supplierPartyId));
  if (read.isError || read.data?.kind === 'not-found') {
    return { kind: 'failed', retry: () => void read.refetch() };
  }
  if (read.data === undefined) return { kind: 'reading' };
  return { kind: 'ready', board: read.data.response };
}
