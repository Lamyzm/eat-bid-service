/** @module 책임: 읽은 쪽마다(100건) 사업장별 값을 묻고, 공고 하나의 값 읽기 상태를 돌려준다. 한 쪽이 실패해도 다른 쪽의 값은 그대로 보인다. */
'use client';

import { useQueries } from '@tanstack/react-query';
import type { NoticeValueRowWire } from '@eatbid/contracts/api/v1/me';
import { useMemo } from 'react';

import { myNoticeQueries } from '@/api/account';
import type { OpenAuction } from '@/api/auctions';

import { useNoticeScope } from '@/app/(workspace)/work/_hooks/use-notice-scope';
import { usePickedBusinesses } from '@/app/(workspace)/work/_hooks/use-picked-businesses';

const PAGE = 100;

export type NoticeValueRead =
  | { readonly kind: 'row'; readonly row: NoticeValueRowWire }
  | { readonly kind: 'loading' }
  | { readonly kind: 'failed'; readonly retry: () => void };

export type NoticeValues = (auctionId: string) => NoticeValueRead;

const LOADING: NoticeValueRead = { kind: 'loading' };

export function useNoticeValues(notices: readonly OpenAuction[]): NoticeValues {
  const { scope } = useNoticeScope();
  const { picked } = usePickedBusinesses();
  const pages = useMemo(() => {
    const ids = notices.map(({ auctionAttemptId }) => auctionAttemptId);
    return Array.from({ length: Math.ceil(ids.length / PAGE) }, (_, index) =>
      ids.slice(index * PAGE, (index + 1) * PAGE)
    );
  }, [notices]);
  const reads = useQueries({
    queries: pages.map((ids) => myNoticeQueries.values(scope, picked, ids)),
    combine: (results) => results.map(({ data, isError, refetch }) => ({ data, isError, refetch }))
  });
  return useMemo(() => {
    const values = new Map<string, NoticeValueRead>();
    pages.forEach((ids, index) => {
      const read = reads[index];
      if (read?.data?.kind === 'values') {
        for (const row of read.data.response.rows) values.set(row.auctionId, { kind: 'row', row });
        return;
      }
      if (read?.isError !== true && read?.data?.kind !== 'forbidden') return;
      const failed: NoticeValueRead = { kind: 'failed', retry: () => void read.refetch() };
      for (const id of ids) values.set(id, failed);
    });
    return (auctionId) => values.get(auctionId) ?? LOADING;
  }, [pages, reads]);
}
