/** @module 책임: 업체에 보낼 투찰 기록이 있는지와 지금 열리는 링크를 읽고, 만들거나 끈 답으로 그 자리를 바꾼다(#1737). */
'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';

import {
  operatorQueries,
  operatorQueryKeys,
  type OperatorFirmRecordLink,
  type OperatorFirmRecordLinkV1Response
} from '@/api/operator';

export type RecordLinkState =
  | { readonly kind: 'reading' }
  | { readonly kind: 'failed'; readonly retrying: boolean; readonly retry: () => void }
  /** 보낼 기록이 없어 링크를 만들 수 없다. */
  | { readonly kind: 'no-record' }
  /** 아직 만들지 않았거나 껐거나 기한이 지났으면 링크가 null이다. */
  | { readonly kind: 'ready'; readonly link: OperatorFirmRecordLink | null };

export function useRecordLink(supplierPartyId: string): RecordLinkState {
  const query = useQuery(operatorQueries.firmRecordLink(supplierPartyId));
  if (query.data !== undefined) {
    return query.data.hasRecord ? { kind: 'ready', link: query.data.link } : { kind: 'no-record' };
  }
  return query.errorUpdateCount === 0
    ? { kind: 'reading' }
    : { kind: 'failed', retrying: query.isFetching, retry: () => void query.refetch() };
}

/** 만들거나 끈 답을 바로 보인다. */
export function usePutRecordLink(
  supplierPartyId: string
): (state: Omit<OperatorFirmRecordLinkV1Response, 'supplierPartyId'>) => Promise<void> {
  const client = useQueryClient();
  return async (state) => {
    const queryKey = operatorQueryKeys.firmRecordLink(supplierPartyId);
    // 명령보다 먼저 시작한 읽기가 늦게 끝나면 옛 링크가 새 링크를 덮는다.
    await client.cancelQueries({ queryKey });
    client.setQueryData(queryKey, { supplierPartyId, ...state });
  };
}
