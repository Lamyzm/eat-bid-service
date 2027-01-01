/** @module 책임: 전국 업체 목록을 브라우저가 직접 읽어 화면이 고를 상태 하나로 돌려준다. 답이 커서 HTML에 싣지 않는다(#1676). */
'use client';

import { useQuery } from '@tanstack/react-query';

import { operatorQueries, type OperatorFirmListV1Response } from '@/api/operator';

type Period = NonNullable<OperatorFirmListV1Response['period']>;

export type FirmListState =
  | { readonly kind: 'reading' }
  | { readonly kind: 'failed'; readonly retry: () => void }
  | { readonly kind: 'forbidden' }
  /** 아직 한 번도 세지 않았다. 업체가 없다는 뜻이 아니다. */
  | { readonly kind: 'uncounted' }
  | {
      readonly kind: 'ready';
      readonly response: OperatorFirmListV1Response;
      readonly period: Period;
    };

export function useFirmList(): FirmListState {
  const query = useQuery(operatorQueries.firmList());
  const read = query.data;
  // 읽어 둔 목록이 있으면 다시 읽다 실패해도 그대로 둔다.
  if (read === undefined) {
    return query.isError
      ? { kind: 'failed', retry: () => void query.refetch() }
      : { kind: 'reading' };
  }
  if (read.kind === 'forbidden') return read;
  const { response } = read;
  return response.period === null
    ? { kind: 'uncounted' }
    : { kind: 'ready', response, period: response.period };
}
