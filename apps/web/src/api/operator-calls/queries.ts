/** @module 책임: 통화 목록과 업체 한 곳의 통화 재료를 읽는 query key와 queryOptions를 소유한다(ADR 0158). */
import { queryOptions } from '@tanstack/react-query';

import { operatorCallPoll, queryFreshness } from '@/shared/lib/time-policy';
import type { ContractRequest } from '../_transport/request-contract';
import { getOperatorCallListWith, getOperatorCallSheetWith } from './calls';

export const operatorCallQueryKeys = {
  all: () => ['operator-calls'] as const,
  // 업체 한 곳과 갈래를 나눈다. 연락 기록을 남길 때마다 목록 전체를 다시 받지 않는다.
  list: () => [...operatorCallQueryKeys.all(), 'list'] as const,
  sheet: (supplierPartyId: string) =>
    [...operatorCallQueryKeys.all(), 'sheet', supplierPartyId] as const
};

export function createOperatorCallQueries(request: ContractRequest) {
  return {
    list() {
      return queryOptions({
        queryKey: operatorCallQueryKeys.list(),
        queryFn: ({ signal }) => getOperatorCallListWith(request, { signal }),
        staleTime: queryFreshness.operatorFirm,
        // 다른 운영자가 맡거나 통화를 시작한 것을 알려 줄 신호가 없어 다시 읽는다. 읽을 권한이 없으면 다시 물어도 같은 답이라 멈춘다.
        refetchInterval: (query) =>
          query.state.data?.kind === 'forbidden' ? false : operatorCallPoll.interval
      });
    },
    sheet(supplierPartyId: string) {
      return queryOptions({
        queryKey: operatorCallQueryKeys.sheet(supplierPartyId),
        queryFn: ({ signal }) => getOperatorCallSheetWith(request, { supplierPartyId, signal }),
        staleTime: queryFreshness.operatorFirm,
        // 번호를 보고 있는 사이 다른 운영자가 전화를 시작한 것도 목록과 같은 시간 안에 보인다.
        refetchInterval: (query) =>
          query.state.data?.kind === 'sheet' ? operatorCallPoll.interval : false
      });
    }
  };
}
