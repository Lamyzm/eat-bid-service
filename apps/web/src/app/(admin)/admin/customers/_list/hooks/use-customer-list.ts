/**
 * @module 책임: 주소의 거르기·정렬·쪽과 화면 상태인 검색어를 합쳐 고객 목록 한 쪽과, 검색어가 있으면 기록 글로만 걸린 고객의 기록 조각을
 * 브라우저 캐시로 읽는다. 첫 화면은 서버가 읽은 답을 그대로 첫 값으로 쓴다.
 */
'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useDeferredValue } from 'react';

import {
  operatorQueries,
  type OperatorCustomerListRead,
  type OperatorCustomerNoteMatch
} from '@/api/operator';

import type { CustomerSearch } from '@/app/(admin)/admin/customers/_utils/customer-search';

/** 검색어 상한은 계약(1~100자)이 정한다. 넘는 글은 보내지 않고 앞 100자로 자른다. */
export const customerQueryMaxLength = 100;

function sameSearch(left: CustomerSearch, right: CustomerSearch): boolean {
  return (
    left.state === right.state &&
    left.changed === right.changed &&
    left.sort === right.sort &&
    left.page === right.page
  );
}

/**
 * 검색어는 글자마다 묻지 않고 React의 지연 값으로 받는다 — 타이머를 쓰지 않는다(raw-timer-value gate). 조건이 바뀌는 동안에는 앞 쪽
 * 답을 그대로 두어 표가 비었다 차지 않게 한다.
 */
export function useCustomerList(input: {
  readonly search: CustomerSearch;
  readonly q: string;
  readonly initialSearch: CustomerSearch;
  readonly initial: OperatorCustomerListRead;
}) {
  const q = useDeferredValue(input.q.trim().slice(0, customerQueryMaxLength));
  const useInitial = q === '' && sameSearch(input.search, input.initialSearch);
  const query = useQuery({
    ...operatorQueries.customerList({ ...input.search, ...(q === '' ? {} : { q }) }),
    ...(useInitial ? { initialData: input.initial } : {}),
    placeholderData: keepPreviousData
  });
  // 조각은 줄을 거드는 것이다. 못 읽으면 조각 없이 줄만 보인다 — 목록 자체의 실패와 섞지 않는다.
  const matches = useQuery({
    ...operatorQueries.customerNoteMatches(q),
    enabled: q !== ''
  });
  const noteMatches = new Map<string, OperatorCustomerNoteMatch['note']>(
    q === '' ? [] : (matches.data?.items ?? []).map((match) => [match.workspaceId, match.note])
  );
  return {
    q,
    noteMatches,
    read: query.data ?? input.initial,
    fetching: query.isFetching,
    /** 조건을 바꾼 뒤 새 답이 오기 전이다. 앞 조건의 줄이 그대로 보인다. */
    stale: query.isPlaceholderData,
    failed: query.isError,
    searching: q !== ''
  };
}
