/**
 * @module 책임: 자리에 넣을 고객을 이름이나 업체명으로 찾아 읽는 중·실패·찾은 고객 셋 가운데 한 상태로 돌려준다(#1600). 고객 목록 화면과 같은 조회를 써서
 * 같은 글에 같은 고객이 나온다.
 */
'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useDeferredValue } from 'react';

import { operatorQueries, type OperatorCustomerSummary } from '@/api/operator';

/** 검색어 상한은 고객 목록 계약(1~100자)이 정한다. */
export const customerQueryMaxLength = 100;

export type CustomerSearchState =
  | { readonly kind: 'reading' }
  | { readonly kind: 'failed'; readonly retry: () => void }
  | {
      readonly kind: 'found';
      readonly customers: readonly OperatorCustomerSummary[];
      /** 맞는 고객 전부의 수다. 한 번에 읽은 고객보다 많을 수 있다. */
      readonly total: number;
      readonly q: string;
    };

/** 글을 바꾸는 동안에는 앞 결과를 그대로 두어 목록이 비었다 차지 않게 한다. */
export function useCustomerSearch(typed: string, enabled: boolean): CustomerSearchState {
  const q = useDeferredValue(typed.trim().slice(0, customerQueryMaxLength));
  const query = useQuery({
    ...operatorQueries.customerList({ sort: 'name', ...(q === '' ? {} : { q }) }),
    placeholderData: keepPreviousData,
    enabled
  });
  if (query.isError || query.data?.kind === 'forbidden') {
    return { kind: 'failed', retry: () => void query.refetch() };
  }
  if (query.data === undefined) return { kind: 'reading' };
  const { items, total } = query.data.response;
  return { kind: 'found', customers: items, total, q };
}
