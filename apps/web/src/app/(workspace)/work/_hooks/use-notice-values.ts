/** @module 책임: 읽은 쪽마다(100건) 사업장별 값을 묻고, 공고 하나의 값 읽기 상태를 돌려준다. 한 쪽이 실패해도 다른 쪽의 값은 그대로 보인다. */
'use client';

import { useQueries, useQueryClient } from '@tanstack/react-query';
import { maxNoticeValueIds, type NoticeValueRowWire } from '@eatbid/contracts/api/v1/me';
import { useMemo } from 'react';

import { myNoticeQueries, myNoticeQueryKeys, type MyNoticeValuesRead } from '@/api/account';
import type { OpenAuction } from '@/api/auctions';
import { useIsHydrating } from '@/shared/lib/use-is-hydrating';

import { useNoticeScope } from '@/app/(workspace)/work/_hooks/use-notice-scope';
import { usePickedBusinesses } from '@/app/(workspace)/work/_hooks/use-picked-businesses';

export type NoticeValueRead =
  | { readonly kind: 'row'; readonly row: NoticeValueRowWire }
  /** 답은 왔는데 이 공고가 없다. 목록을 읽은 뒤 마감됐거나 취소됐다. */
  | { readonly kind: 'gone' }
  | { readonly kind: 'loading' }
  | { readonly kind: 'failed'; readonly retry: () => void };

export type NoticeValues = (auctionId: string) => NoticeValueRead;

const LOADING: NoticeValueRead = { kind: 'loading' };
const GONE: NoticeValueRead = { kind: 'gone' };
const ALL_LOADING: NoticeValues = () => LOADING;

export function useNoticeValues(notices: readonly OpenAuction[]): NoticeValues {
  const { scope } = useNoticeScope();
  const { picked } = usePickedBusinesses();
  const cache = useQueryClient();
  const isHydrating = useIsHydrating();
  const pages = useMemo(() => {
    const ids = notices.map(({ auctionAttemptId }) => auctionAttemptId);
    return Array.from({ length: Math.ceil(ids.length / maxNoticeValueIds) }, (_, index) =>
      ids.slice(index * maxNoticeValueIds, (index + 1) * maxNoticeValueIds)
    );
  }, [notices]);
  const reads = useQueries({
    queries: pages.map((ids) => myNoticeQueries.values(scope, picked, ids)),
    combine: (results) => results.map(({ data, isError, refetch }) => ({ data, isError, refetch }))
  });
  const known = useMemo((): NoticeValues => {
    const values = new Map<string, NoticeValueRead>();
    // 목록이 한 건만 바뀌어도 100건의 경계가 밀려 새 물음이 된다. 답이 올 때까지 같은 사업장으로 이미 읽은 값을 그대로 보인다. 나중에 받은 답이 앞선 답을 덮어야
    // 방금 정해진 값이 열기 전 상태로 돌아가지 않는다.
    if (reads.some(({ data }) => data === undefined)) {
      const kept = cache
        .getQueryCache()
        .findAll({ queryKey: myNoticeQueryKeys.valuesOf(scope, picked) })
        .toSorted((a, b) => a.state.dataUpdatedAt - b.state.dataUpdatedAt);
      for (const { state } of kept) {
        const read = state.data as MyNoticeValuesRead | undefined;
        if (read?.kind === 'values')
          for (const row of read.response.rows) values.set(row.auctionId, { kind: 'row', row });
      }
    }
    pages.forEach((ids, index) => {
      const read = reads[index];
      if (read?.data?.kind === 'values') {
        for (const id of ids) values.set(id, GONE);
        for (const row of read.data.response.rows) values.set(row.auctionId, { kind: 'row', row });
        return;
      }
      if (read?.isError !== true && read?.data?.kind !== 'forbidden') return;
      const failed: NoticeValueRead = { kind: 'failed', retry: () => void read.refetch() };
      for (const id of ids) values.set(id, failed);
    });
    return (auctionId) => values.get(auctionId) ?? LOADING;
  }, [pages, reads, cache, scope, picked]);
  return isHydrating ? ALL_LOADING : known;
}
