/** @module 책임: 새 공고와 결과가 섞인 목록을 고른 조건으로 읽고, 끝에 닿으면 더 이른 묶음을 잇는다. 목록이 표지보다 뒤처졌으면 다시 읽는다. */
'use client';

import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import {
  intakeQueries,
  intakeQueryKeys,
  WHOLE_FEED,
  type IntakeFeedGroup,
  type IntakeFeedInput,
  type IntakeFeedPage
} from '@/api/intake';

import { useRereadWhenBehind } from '@/app/(workspace)/home/_hooks/use-build-read';
import type { BuiltRead } from '@/app/(workspace)/home/_utils/intake-mark';
import { kstDayOf } from '@/app/(workspace)/home/_utils/national-days';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';

export interface FeedRead {
  /** 이 묶음들이 걸린 조건이다. 조건을 바꾸는 동안에는 앞 조건이다. */
  readonly asked: IntakeFeedInput;
  /** 늦게 들어온 묶음부터다. 섞인 차례는 서버가 정한다. */
  readonly groups: readonly IntakeFeedGroup[];
  /** 이 묶음들이 들어온 날이다. 오늘 전국에 들어온 소식이 하나도 없으면 지난 날이다. */
  readonly listedDay: string;
  readonly today: string;
}

/** 더 이른 묶음을 받는 자리다. */
export interface EarlierGroups {
  readonly state: 'idle' | 'loading' | 'failed';
  readonly load: () => void;
}

export interface FeedState {
  readonly read: ReadState<FeedRead>;
  /** 더 이른 묶음이 없으면 null이다. */
  readonly earlier: EarlierGroups | null;
  /** 고른 조건의 목록이 나온 build와 담은 결과 수집의 시각이다. 아직 받지 못했거나 앞 조건의 목록을 보이는 중이면 null이다. */
  readonly built: BuiltRead | null;
}

function builtOf({ asked, meta }: IntakeFeedPage): BuiltRead {
  const notices = meta.lineage.notices.buildId;
  const results = meta.lineage.results.buildId;
  const resultsThrough = meta.collected?.resultsThrough;
  switch (asked.kind) {
    case null:
      return { asOf: meta.asOf, builds: { notices, results }, resultsThrough };
    case 'notices':
      return { asOf: meta.asOf, builds: { notices } };
    case 'results':
      return { asOf: meta.asOf, builds: { results }, resultsThrough };
  }
}

export function useFeed(input: IntakeFeedInput): FeedState {
  const options = intakeQueries.feed(input);
  const query = useInfiniteQuery(options);
  const { data, isError, isPlaceholderData, refetch, fetchNextPage } = query;
  // 받은 것이 같으면 같은 목록을 준다. 목록을 그리는 쪽이 앞 목록과 견준다.
  const value = useMemo(() => feedReadOf(data?.pages ?? []), [data]);
  const first = data?.pages[0];
  const built = first === undefined || isPlaceholderData ? null : builtOf(first);
  useRereadWhenBehind(options.queryKey, built, useRereadAll(refetch));
  const load = useCallback(() => void fetchNextPage({ cancelRefetch: false }), [fetchNextPage]);
  if (value === null)
    return {
      read: isError ? { kind: 'failed', retry: () => void refetch() } : { kind: 'pending' },
      earlier: null,
      built
    };
  return {
    read: { kind: 'ready', value, refreshing: isPlaceholderData },
    earlier:
      query.hasNextPage && !isPlaceholderData ? { state: earlierStateOf(query), load } : null,
    built
  };
}

function feedReadOf(pages: readonly IntakeFeedPage[]): FeedRead | null {
  const [first] = pages;
  if (first === undefined) return null;
  return {
    asked: first.asked,
    groups: pages.flatMap(({ groups }) => groups),
    listedDay: first.listedDay,
    today: kstDayOf(first.meta.asOf)
  };
}

type Refetch = Parameters<typeof useRereadWhenBehind>[2];

/**
 * 목록을 다시 읽을 때 펴 둔 묶음의 나머지 줄도 다시 읽는다. 한쪽만 읽으면 한 묶음 안에 서로 다른 때 읽은 줄이 섞인다. 나머지를 받던 요청은 취소하고 새로 부른다. 앞
 * 답으로 끝나면 빠진 공고가 다음에 다시 읽을 때까지 남는다.
 */
function useRereadAll(refetch: Refetch): Refetch {
  const client = useQueryClient();
  return useCallback(
    (options) =>
      Promise.all([
        refetch(options),
        client.invalidateQueries({ queryKey: intakeQueryKeys.feedGroups() })
      ]),
    [client, refetch]
  );
}

function earlierStateOf({
  isFetchingNextPage,
  isFetchNextPageError
}: {
  readonly isFetchingNextPage: boolean;
  readonly isFetchNextPageError: boolean;
}): EarlierGroups['state'] {
  if (isFetchingNextPage) return 'loading';
  return isFetchNextPageError ? 'failed' : 'idle';
}

/** 칸에 손이 가면 펼친 첫 목록을 미리 읽는다. */
export function usePrepareFeed(): () => void {
  const client = useQueryClient();
  return () => void client.prefetchInfiniteQuery(intakeQueries.feed(WHOLE_FEED));
}
