/** @module 책임: 운영자 업체 검색·고객 목록 query key와 queryOptions를 소유한다(#251·#384). */
import { queryOptions } from '@tanstack/react-query';

import type { ContractRequest } from '../_transport/request-contract';
import { listOperatorCustomersWith, type OperatorCustomerListInput } from './customers';
import { searchOperatorFirmsWith } from './firms';

/**
 * 검색 결과는 계정마다 다르지 않은 업체 관측이라 principal 하위 트리에 두지 않는다. 운영자가 아니면 서버가 403을 내고 화면에
 * 검색 칸 자체가 없다. 검색어는 걷은 문자열 그대로 key의 마지막 자리다 — 앞뒤 공백만 다른 두 질문을 같은 답으로 본다.
 *
 * 고객 목록은 운영 명령(발급·연장·취소·해지) 뒤에 통째로 무효화한다. 줄 하나의 이용권이 바뀌면 칩 수와 정렬 자리가 함께 바뀐다.
 */
export const operatorQueryKeys = {
  all: () => ['operator'] as const,
  firmSearch: (q: string) => [...operatorQueryKeys.all(), 'firm-search', q] as const,
  customers: () => [...operatorQueryKeys.all(), 'customers'] as const,
  customerList: (input: OperatorCustomerListInput) =>
    [...operatorQueryKeys.customers(), 'list', input] as const
};

export function createOperatorQueries(request: ContractRequest) {
  return {
    firmSearch(q: string) {
      return queryOptions({
        queryKey: operatorQueryKeys.firmSearch(q),
        queryFn: ({ signal }) => searchOperatorFirmsWith(request, { q, signal }),
        // 업체 이름과 최근 명단은 하루에 몇 번 바뀌는 관측이다. 같은 검색어를 되돌아 칠 때 다시 묻지 않는다.
        staleTime: 5 * 60_000
      });
    },
    customerList(input: OperatorCustomerListInput) {
      return queryOptions({
        queryKey: operatorQueryKeys.customerList(input),
        queryFn: ({ signal }) => listOperatorCustomersWith(request, { ...input, signal })
      });
    }
  };
}
