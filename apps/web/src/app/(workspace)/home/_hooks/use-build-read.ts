/**
 * @module 책임: 전국 칸의 조회 하나를 칸이 고를 상태로 바꾸고, 표지가 알린 build가 응답보다 앞서면 그 조회만 다시 읽는다. 표지를 읽을 때마다 많아야 한 번
 * 부르므로, 서버가 같은 답을 돌려줘도 요청이 몰리지 않는다.
 */
'use client';

import { hashKey, useQuery, type QueryKey, type UseQueryOptions } from '@tanstack/react-query';
import { useEffect } from 'react';

import { isBehind, type BuiltRead, type IntakeLane } from '../_utils/intake-mark';
import type { ReadState } from '../_utils/read-state';
import { useIntakeMarks } from './use-intake-marks';

export function useBuildRead<Read extends BuiltRead, Key extends QueryKey>(
  options: UseQueryOptions<Read, Error, Read, Key>,
  lane: IntakeLane
): ReadState<Read> {
  const { data, isError, isPlaceholderData, refetch } = useQuery(options);
  const marks = useIntakeMarks();
  const behindAt =
    data !== undefined && !isPlaceholderData && isBehind(data, marks, lane)
      ? (marks?.asOf ?? null)
      : null;
  // 조건을 바꿔 전에 받아 둔 답으로 돌아가도 그 답이 낡았으면 다시 읽는다. 표지 시각은 그대로라 조회의 열쇠를 함께 본다.
  const asked = hashKey(options.queryKey);
  useEffect(() => {
    if (behindAt !== null) void refetch({ cancelRefetch: false });
  }, [asked, behindAt, refetch]);

  if (data !== undefined) return { kind: 'ready', value: data, refreshing: isPlaceholderData };
  return isError ? { kind: 'failed', retry: () => void refetch() } : { kind: 'pending' };
}
