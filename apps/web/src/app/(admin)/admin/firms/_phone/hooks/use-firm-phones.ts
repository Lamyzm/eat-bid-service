/** @module 책임: 업체의 출처별 전화번호를 읽어, 번호 칸이 고를 상태 하나로 돌려준다(#1685). */
'use client';

import { useQuery } from '@tanstack/react-query';

import {
  operatorQueries,
  type OperatorFirmPhoneEntry,
  type OperatorFirmPhonesV1Response
} from '@/api/operator';

export type FirmPhonesState =
  | { readonly kind: 'reading' }
  | { readonly kind: 'failed'; readonly retrying: boolean; readonly retry: () => void }
  | { readonly kind: 'ready'; readonly entries: readonly OperatorFirmPhoneEntry[] };

/** @param initial 서버 화면이 함께 읽은 칸이다. 서버가 읽지 못했거나 서버 화면이 아니면 null이고, 브라우저가 읽는다. */
export function useFirmPhones(
  supplierPartyId: string,
  initial: OperatorFirmPhonesV1Response | null = null
): FirmPhonesState {
  const query = useQuery({
    ...operatorQueries.firmPhones(supplierPartyId),
    initialData: initial ?? undefined
  });
  // 읽어 둔 칸이 있으면 다시 읽다 실패해도 그대로 둔다.
  if (query.data !== undefined) return { kind: 'ready', entries: query.data.phones };
  return query.errorUpdateCount === 0
    ? { kind: 'reading' }
    : { kind: 'failed', retrying: query.isFetching, retry: () => void query.refetch() };
}
