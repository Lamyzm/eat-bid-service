/** @module 책임: 고른 기간·사업장에서 `eatbid 추천`이 어느 방식인지 읽는다. 새 범위를 받는 동안의 답이 단추용과 공고용으로 다르다. */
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

function useSourceRead() {
  const { owner, scope } = useResultScope();
  const { data, isPending, isPlaceholderData } = useQuery({
    ...resultBoardQueries.methods(owner, scope, 'span'),
    placeholderData: keepPreviousData
  });
  const response = data?.kind === 'methods' ? data.response : UNREAD;
  const source = useMemo(() => selectedSourceOf(response), [response]);
  return { source, isReceived: !isPending && !isPlaceholderData };
}

/** 방식 단추와 표가 쓴다. 새 범위를 받는 동안에는 앞 범위의 것을 지켜 단추가 사라졌다 나타나지 않는다. */
export function useSelectedSource(): SelectedSource {
  return useSourceRead().source;
}

/** 공고 한 건의 값에 이름을 붙일 때 쓴다. 이 범위의 것을 받기 전에는 null이다. 앞 범위의 방식을 붙이면 다른 방식의 값을 그 이름으로 부른다. */
export function useReceivedSource(): SelectedSource | null {
  const { source, isReceived } = useSourceRead();
  return isReceived ? source : null;
}
