/** @module 책임: 사업장이 늘거나 줄면 함께 달라지는 조회 — 사업장 목록, 준비 상태, 홈·결과의 집계와 넣을 공고의 내 기록 — 를 다시 읽게 한다. */
'use client';

import { useQueryClient } from '@tanstack/react-query';

import {
  accountQueries,
  myHomeQueryKeys,
  myNoticeQueryKeys,
  myResultsQueryKeys,
  resultBoardQueryKeys
} from '@/api/account';
import { useAccountScope } from '@/app/(workspace)/account/_hooks/use-account-scope';

export function useRefreshBusinesses() {
  const client = useQueryClient();
  const { scope } = useAccountScope();
  return () =>
    Promise.all(
      [
        accountQueries.businesses(scope).queryKey,
        accountQueries.readiness(scope).queryKey,
        myHomeQueryKeys.root(scope),
        resultBoardQueryKeys.root(scope),
        myResultsQueryKeys.root(scope),
        myNoticeQueryKeys.root(scope)
      ].map((queryKey) => client.invalidateQueries({ queryKey }))
    );
}
