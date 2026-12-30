/**
 * @module 책임: 펼친 시계에 놓을 공고의 사업장별 값을 읽는다. 응답에 실은 금액은 보인 값으로 장부에 남으므로(ADR 0068) 칸을 펼쳤을 때만 부르고 미리 받지 않는다.
 */
'use client';

import { useQueries, useQueryClient } from '@tanstack/react-query';
import { maxNoticeValueIds, type NoticeValueRowWire } from '@eatbid/contracts/api/v1/me';
import { useMemo } from 'react';

import { knownNoticeValues, myNoticeQueries, type MyNoticeValuesRead } from '@/api/account';

import { useHomeScope } from '@/app/(workspace)/home/_hooks/use-home-scope';
import type { ClockBoard } from '../utils/clock-board';
import { idPages } from '../utils/id-pages';

export interface DayValues {
  readonly rows: ReadonlyMap<string, NoticeValueRowWire>;
  /** 답을 기다리는데 보일 값이 하나도 없는가다. */
  readonly isPending: boolean;
  /** 못 읽은 묶음을 다시 읽는다. 다 읽었으면 null이다. */
  readonly retry: (() => void) | null;
}

const rowsOf = (read: MyNoticeValuesRead | undefined) =>
  read?.kind === 'values' ? read.response.rows : [];

/**
 * 넣을 수 있는 공고에만 묻는다. 마감한 공고의 추천은 답에 없다. 사업장은 주소가 아니라 판에서 읽는다. 새 사업장의 판이 다 모이기 전에 앞 판의 공고를 새 사업장으로 물으면 보이지
 * 않은 값이 장부에 남는다.
 */
export function useDayValues({
  picked,
  notices
}: Pick<ClockBoard, 'picked' | 'notices'>): DayValues {
  const { scope } = useHomeScope();
  const cache = useQueryClient();
  const pages = useMemo(
    () =>
      idPages(
        notices.flatMap(({ auctionId, isOpen }) => (isOpen ? [auctionId] : [])),
        maxNoticeValueIds
      ),
    [notices]
  );
  const reads = useQueries({
    queries: pages.map((ids) => myNoticeQueries.values(scope, picked, ids)),
    combine: (results) =>
      results.map(({ data, isPending, isError, refetch }) => ({
        rows: rowsOf(data),
        isPending,
        hasFailed: isError || data?.kind === 'forbidden',
        refetch
      }))
  });
  const isWaiting = reads.some(({ isPending }) => isPending);
  const rows = useMemo(() => {
    // 공고가 하나만 마감해도 묶음이 새 물음이 된다. 답이 올 때까지 이미 읽은 값을 보인다.
    const known = isWaiting ? knownNoticeValues(cache, scope, picked) : [];
    return new Map(
      [...known, ...reads.flatMap((read) => read.rows)].map((row) => [row.auctionId, row])
    );
  }, [reads, isWaiting, cache, scope, picked]);
  const failed = reads.filter(({ hasFailed }) => hasFailed);
  return {
    rows,
    isPending: isWaiting && !pages.some((ids) => ids.some((id) => rows.has(id))),
    retry: failed.length === 0 ? null : () => failed.forEach(({ refetch }) => void refetch())
  };
}
