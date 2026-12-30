/**
 * @module 책임: 새 공고가 반영됐을 때 공고 쪽 읽기(목록과 요약, 공고마다의 값 상태, 넣은 금액)를 함께 다시 부른다. 하나만 다시 읽으면 목록에 새로 선 공고의 값 상태를 모른다.
 */
'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { myNoticeQueryKeys } from '@/api/account';
import { noticeQueryKeys } from '@/api/auctions';

import { useHomeScope } from '@/app/(workspace)/home/_hooks/use-home-scope';

export function useNoticeReread() {
  const { scope } = useHomeScope();
  const client = useQueryClient();
  return useCallback(
    (options: { readonly cancelRefetch: boolean }) =>
      Promise.all(
        [noticeQueryKeys.root(), myNoticeQueryKeys.root(scope)].map((queryKey) =>
          client.invalidateQueries({ queryKey }, options)
        )
      ),
    [client, scope]
  );
}
