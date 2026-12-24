/** @module 책임: 묶음 하나에서 미리 받은 줄 뒤의 나머지를 `더 보기`를 눌렀을 때만 읽는다. */
'use client';

import { useInfiniteQuery } from '@tanstack/react-query';

import { intakeQueries, type IntakeFeedGroup, type IntakeFeedInput } from '@/api/intake';

export interface GroupRest {
  /** 이어 받은 조각이다. 받은 차례대로다. */
  readonly parts: readonly IntakeFeedGroup[];
  /** `done`은 서버에 남은 줄이 없는 것이다. */
  readonly state: 'idle' | 'loading' | 'failed' | 'done';
  /** 다음 조각을 받는다. 앞에서 실패했으면 실패한 것부터 다시 받는다. */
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
    // 묶음이 줄어 이어 읽을 것이 없어지면 앞에 받은 조각도 버린다. 꺼진 조회는 다시 읽지 않아, 빠진 공고가 그대로 남는다.
    parts: opened ? (query.data?.pages.filter((part) => part !== null) ?? []) : [],
    state: stateOf(query),
    load: () =>
      void (query.data === undefined || query.isRefetchError
        ? query.refetch()
        : query.fetchNextPage())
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
