/** @module 책임: 넣은 공고 목록의 조건(칩 `f`, 찾기 `q`, 값 방식)을 주소에서 읽어 목록을 부른다. */
'use client';

import { useQueryState } from 'nuqs';
import { useCallback, useMemo, useState } from 'react';

import { useMethod } from '@/app/(workspace)/results/_hooks/use-method';
import { useResultAuctions } from '@/app/(workspace)/results/_hooks/use-result-auctions';
import { useResultScope } from '@/app/(workspace)/results/_hooks/use-result-scope';
import { boardSearchParsers } from '@/app/(workspace)/results/_utils/board-search';
import { auctionFilter, type ListFilter } from '../utils/list-filters';

/** @param wanted 목록이 보일 때만 참이다. 점 그림을 보는 동안에는 목록을 부르지 않는다. */
export function useMyList(wanted: boolean) {
  const { method } = useMethod();
  const [filter, setFilter] = useQueryState('f', boardSearchParsers.f);
  const [q, setQ] = useQueryState('q', boardSearchParsers.q);
  const list = useMemo(
    () => ({ filter: auctionFilter(filter, method), q, counts: true }),
    [filter, method, q]
  );
  const { scope } = useResultScope();
  const listed = useResultAuctions(list, wanted);
  const isRefreshing = listed.kind === 'ready' && listed.refreshing;
  // 찾기를 바꾸면 칩의 건수도 바뀐다. 칩만 바꿀 때는 건수가 그대로라, 지금 보이는 건수가 어느 찾기의 것인지 기억한다.
  const [countedQ, setCountedQ] = useState(q);
  if (listed.kind === 'ready' && !isRefreshing && countedQ !== q) setCountedQ(q);
  return {
    method,
    filter,
    pickFilter: useCallback((next: ListFilter) => void setFilter(next), [setFilter]),
    q,
    search: useCallback((next: string) => void setQ(next), [setQ]),
    listed,
    isRefreshing,
    /** 칩의 건수를 새로 받는 동안 참이다. */
    isCounting: listed.kind === 'pending' || (isRefreshing && countedQ !== q),
    /** 목록이 답하는 물음이다. 달라지면 다른 목록이다. */
    listKey: [scope.fromMonth, scope.throughMonth, scope.businessIds, filter, q].join('|')
  };
}
