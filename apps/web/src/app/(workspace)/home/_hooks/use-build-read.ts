/**
 * @module 책임: 응답이 표지보다 뒤처졌으면(`isBehind`) 부르는 쪽이 준 읽기를 다시 부른다. 전국 칸과 시계 칸이 쓴다. 한 번에 끝나는 조회는 칸이 고를 상태로도
 * 바꾼다(`useBuildRead`). 표지를 읽을 때마다 많아야 한 번 부르므로, 서버가 같은 답을 돌려줘도 요청이 몰리지 않는다.
 */
'use client';

import { hashKey, useQuery, type QueryKey, type UseQueryOptions } from '@tanstack/react-query';
import { useEffect } from 'react';

import { isBehind, type BuiltRead } from '../_utils/intake-mark';
import type { ReadState } from '../_utils/read-state';
import { useIntakeMarks } from './use-intake-marks';

/** `built`는 지금 조건으로 받은 응답이다. 아직 없거나 앞 조건의 응답을 보이는 중이면 null이다. */
export function useRereadWhenBehind(
  queryKey: QueryKey,
  built: BuiltRead | null,
  refetch: (options: { readonly cancelRefetch: boolean }) => Promise<unknown>
): void {
  const marks = useIntakeMarks();
  // 조건을 바꿔 전에 받아 둔 답으로 돌아가도 그 답이 낡았으면 다시 읽는다. 표지 시각은 그대로라 조회의 열쇠를 함께 본다.
  const due =
    built !== null && isBehind(built, marks) ? `${hashKey(queryKey)} ${marks?.asOf}` : null;
  useEffect(() => {
    if (due !== null) void refetch({ cancelRefetch: false });
  }, [due, refetch]);
}

export function useBuildRead<Read, Key extends QueryKey>(
  options: UseQueryOptions<Read, Error, Read, Key>,
  builtOf: (read: Read) => BuiltRead
): ReadState<Read> {
  const { data, isError, isPlaceholderData, refetch } = useQuery(options);
  useRereadWhenBehind(
    options.queryKey,
    data === undefined || isPlaceholderData ? null : builtOf(data),
    refetch
  );
  if (data !== undefined) return { kind: 'ready', value: data, refreshing: isPlaceholderData };
  return isError ? { kind: 'failed', retry: () => void refetch() } : { kind: 'pending' };
}
