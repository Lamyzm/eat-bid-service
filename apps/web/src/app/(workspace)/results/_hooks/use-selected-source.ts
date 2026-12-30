/** @module 책임: 고른 기간·사업장에서 `eatbid 추천`이 어느 방식인지 읽는다. 새 범위를 받는 동안에는 앞 범위의 것을 지켜 방식 단추가 사라졌다 나타나지 않는다. */
'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { resultBoardQueries } from '@/api/account';
import {
  selectedSourceOf,
  type SelectedSource
} from '@/entities/value-method/utils/selected-source';

import { useResultScope } from './use-result-scope';

/** 받기 전에는 어느 방식인지 모르므로 합치지 않는다. */
const UNREAD = { methods: [] };

export function useSelectedSource(): SelectedSource {
  const { owner, scope } = useResultScope();
  const { data } = useQuery({
    ...resultBoardQueries.methods(owner, scope, 'span'),
    placeholderData: keepPreviousData
  });
  const response = data?.kind === 'methods' ? data.response : UNREAD;
  return useMemo(() => selectedSourceOf(response), [response]);
}
