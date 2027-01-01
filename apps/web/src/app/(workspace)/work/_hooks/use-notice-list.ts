/** @module 책임: 지금 거름의 공고를 100건씩 이어 읽는다. 거름을 바꾸면 앞 공고를 남기지 않고 처음부터 읽는다(#1307). 빈 목록도 다 읽은 답이다. */
'use client';

import { hashKey, skipToken, useInfiniteQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { noticeQueries, type OpenAuction } from '@/api/auctions';

import { useNoticeFilter } from '@/app/(workspace)/work/_hooks/use-notice-filter';
import { listInputOf } from '@/entities/open-notice/utils/notice-input';
import type { ReadState } from '@/app/(workspace)/work/_utils/read-state';

export interface NoticeList {
  /** 거른 조건의 열쇠다. 조건이 같으면 새 자료가 들어와도 같다. */
  readonly condition: string;
  readonly notices: readonly OpenAuction[];
  /** 이 조건에 맞는 공고 전체 수다. */
  readonly total: number;
  /** 거름이 없을 때의 수다. 0이면 마감 전인 공고가 아예 없다. */
  readonly openTotal: number;
  readonly today: string;
  /** 첫 쪽을 읽은 서버 시각이다. 남은 시간을 여기서 이어 센다. */
  readonly asOf: string;
  /** 다음 쪽이 없으면 null이다. */
  readonly more: {
    readonly load: () => void;
    /** 다음 쪽을 읽거나, 못 읽은 뒤 다시 읽는 중이다. 뒤에서 혼자 다시 읽는 것은 아니다. */
    readonly loading: boolean;
    readonly failed: boolean;
    /** 무엇이든 읽는 중이다. 이때의 `load`는 아무 일도 하지 않으므로, 끝난 뒤 다시 부른다. 서버와 브라우저의 첫 그림에서 값이 달라 화면에 그리지 않는다. */
    readonly isReading: boolean;
  } | null;
}

export function useNoticeList(): ReadState<NoticeList> {
  const state = useNoticeFilter();
  const filter = state.kind === 'ready' ? state.value.filter : null;
  const options = noticeQueries.list(filter === null ? {} : listInputOf(filter));
  const query = useInfiniteQuery({
    ...options,
    queryFn: filter === null ? skipToken : options.queryFn
  });
  const { data } = query;
  const notices = useMemo(() => {
    // 이어 읽는 사이 마감 시각이 바뀐 공고는 두 쪽에 걸칠 수 있다. 같은 공고를 두 줄로 그리지 않는다.
    const seen = new Map<string, OpenAuction>();
    for (const { auctions } of data?.pages ?? [])
      for (const notice of auctions)
        if (!seen.has(notice.auctionAttemptId)) seen.set(notice.auctionAttemptId, notice);
    return [...seen.values()];
  }, [data]);
  if (state.kind !== 'ready') return state;
  const [first] = data?.pages ?? [];
  if (filter === null || first === undefined)
    return query.isError
      ? { kind: 'failed', retry: () => void query.refetch() }
      : { kind: 'pending' };
  const failed = query.isFetchNextPageError;
  return {
    kind: 'ready',
    refreshing: state.refreshing,
    value: {
      condition: hashKey(options.queryKey),
      notices,
      total: first.meta.sampleCount,
      openTotal: state.value.open.total,
      today: filter.today,
      asOf: first.meta.asOf,
      more: query.hasNextPage
        ? {
            // 이어 읽던 자리가 서버에서 사라졌으면 다음 쪽만 다시 물어도 또 실패한다. 첫 쪽부터 다시 읽는다.
            // 다시 읽는 중에 다음 쪽을 물으면 그 읽기가 취소되고 사라진 자리를 또 묻게 되므로 끝날 때까지 받지 않는다.
            load: () => {
              if (query.isFetching) return;
              void (failed ? query.refetch() : query.fetchNextPage());
            },
            loading: query.isFetchingNextPage || (failed && query.isFetching),
            failed,
            isReading: query.isFetching
          }
        : null
    }
  };
}
