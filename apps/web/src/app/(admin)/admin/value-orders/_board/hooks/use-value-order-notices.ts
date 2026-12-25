/** @module 책임: 거른 조건의 공고를 쪽으로 이어 읽어 화면이 고를 상태 하나로 돌려준다. */
'use client';

import { useInfiniteQuery } from '@tanstack/react-query';

import {
  operatorQueries,
  type OperatorValueOrderNotice,
  type OperatorValueOrderNoticesInput,
  type OperatorValueOrderNoticesRead
} from '@/api/operator';

import { uniqueNotices } from '../utils/present-value-orders';

export type ValueOrderNoticesState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'failed'; readonly retry: () => void }
  | { readonly kind: 'forbidden' }
  | {
      readonly kind: 'notices';
      readonly notices: readonly OperatorValueOrderNotice[];
      readonly remaining: number;
      readonly refreshing: boolean;
      readonly more: {
        readonly run: () => void;
        readonly pending: boolean;
        readonly failed: boolean;
      };
    };

export function useValueOrderNotices(input: {
  readonly notices: OperatorValueOrderNoticesInput;
  readonly initialNotices: OperatorValueOrderNoticesInput;
  /** 공고 탭이 아닌 주소로 들어왔으면 서버가 읽지 않아 `null`이다. */
  readonly initial: OperatorValueOrderNoticesRead | null;
}): ValueOrderNoticesState {
  const { notices, initialNotices, initial } = input;
  const options = operatorQueries.valueOrderNotices(notices);
  const isInitial =
    notices.month === initialNotices.month &&
    notices.areaId === initialNotices.areaId &&
    notices.businessId === initialNotices.businessId &&
    notices.multipleOnly === initialNotices.multipleOnly;
  const query = useInfiniteQuery({
    ...options,
    ...(isInitial && initial !== null
      ? { initialData: { pages: [initial], pageParams: [options.initialPageParam] } }
      : {})
  });
  // 이어 읽기가 실패해도 보이던 공고는 남긴다. 조건을 바꾼 첫 읽기가 실패하면 앞 조건의 공고를 남기지 않는다.
  if (query.data === undefined || (query.isError && query.isPlaceholderData)) {
    return query.isError
      ? { kind: 'failed', retry: () => void query.refetch() }
      : { kind: 'loading' };
  }
  const pages = query.data.pages.flatMap((page) =>
    page.kind === 'notices' ? [page.response] : []
  );
  const last = pages.at(-1);
  if (last === undefined || pages.length < query.data.pages.length) return { kind: 'forbidden' };
  const shown = uniqueNotices(pages.map((page) => page.notices));
  return {
    kind: 'notices',
    notices: shown,
    remaining: query.hasNextPage ? Math.max(last.total - shown.length, 0) : 0,
    refreshing: query.isPlaceholderData,
    more: {
      run: () => void query.fetchNextPage(),
      pending: query.isFetchingNextPage,
      failed: query.isFetchNextPageError
    }
  };
}
