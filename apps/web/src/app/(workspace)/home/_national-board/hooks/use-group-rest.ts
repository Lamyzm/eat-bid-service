/** @module 책임: 묶음 하나에서 미리 받은 줄 뒤의 나머지를 `더 보기`를 눌렀을 때만 읽는다. */
'use client';

import { useInfiniteQuery } from '@tanstack/react-query';

import { intakeQueries, type IntakeFeedGroup, type IntakeFeedInput } from '@/api/intake';

export interface GroupRest {
  /** 이어 받은 조각이다. 받은 차례대로다. */
  readonly parts: readonly IntakeFeedGroup[];
  readonly state: 'idle' | 'loading' | 'failed';
  /** 다음 조각을 받는다. 앞에서 실패했으면 그 조각을 다시 받는다. */
  readonly load: () => void;
}

export function useGroupRest(
  { kind, arrivedAt, rows }: IntakeFeedGroup,
  { sido, sigungus }: IntakeFeedInput,
  opened: boolean
): GroupRest {
  const query = useInfiniteQuery({
    ...intakeQueries.feedGroup(
      { kind, arrivedAt, sido, sigungus },
      rows.at(-1)?.auctionAttemptId ?? ''
    ),
    enabled: opened
  });
  return {
    parts: query.data?.pages.filter((part) => part !== null) ?? [],
    state: query.isFetching ? 'loading' : query.isError ? 'failed' : 'idle',
    load: () => void (query.data === undefined ? query.refetch() : query.fetchNextPage())
  };
}
