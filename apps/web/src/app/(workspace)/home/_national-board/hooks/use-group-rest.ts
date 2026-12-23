/** @module 책임: 묶음 하나에서 미리 받은 줄 뒤의 나머지를 `더 보기`를 눌렀을 때만 읽는다. */
'use client';

import { useInfiniteQuery } from '@tanstack/react-query';

import { intakeQueries, type IntakeFeedGroup, type IntakeFeedInput } from '@/api/intake';

export interface GroupRest {
  /** 이어 받은 조각이다. 받은 차례대로다. */
  readonly parts: readonly IntakeFeedGroup[];
  /** `done`은 서버에 남은 줄이 없는 것이다. */
  readonly state: 'idle' | 'loading' | 'failed' | 'done';
  /** 다음 조각을 받는다. 앞에서 실패했으면 그 조각을 다시 받는다. */
  readonly load: () => void;
}

export function useGroupRest(
  { kind, arrivedAt, count, rows }: IntakeFeedGroup,
  { sido, sigungus }: IntakeFeedInput,
  opened: boolean
): GroupRest {
  const query = useInfiniteQuery({
    ...intakeQueries.feedGroup(
      { kind, arrivedAt, sido, sigungus },
      { after: rows.at(-1)?.auctionAttemptId ?? '', count }
    ),
    enabled: opened
  });
  return {
    parts: query.data?.pages.filter((part) => part !== null) ?? [],
    state: stateOf(query),
    load: () => void (query.data === undefined ? query.refetch() : query.fetchNextPage())
  };
}

function stateOf({
  data,
  isFetching,
  isError,
  hasNextPage
}: {
  readonly data: unknown;
  readonly isFetching: boolean;
  readonly isError: boolean;
  readonly hasNextPage: boolean;
}): GroupRest['state'] {
  if (isFetching) return 'loading';
  if (isError) return 'failed';
  return data === undefined || hasNextPage ? 'idle' : 'done';
}
