/**
 * @module 책임: 결과 화면을 보는 동안 새 개찰 결과가 반영되면 지금 보이는 읽기를 한 번 다시 부른다(ADR 0129 결정 4). 앞 숫자는 새 답이 올 때까지 그대로다. 다시
 * 읽기에 실패하면 다음 표지가 왔을 때 못 읽은 것만 이어 읽는다.
 */
'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { resultBoardQueryKeys } from '@/api/account';

import { unreadMark } from '../_utils/intake';
import { useBoardScope } from './use-board-scope';
import { useIntakeMarks } from './use-intake-marks';
import { useRecentPeriods } from './use-periods';

export function useBoardRefresh(): void {
  const { owner } = useBoardScope();
  const client = useQueryClient();
  const marks = useIntakeMarks();
  const recent = useRecentPeriods();
  const counted = recent.kind === 'ready' ? recent.value.meta : undefined;
  const mark = marks === null || counted === undefined ? null : unreadMark(counted, marks);
  const readAt = marks?.asOf;
  const asked = useRef<string | null>(null);
  const unread = useRef(false);
  useEffect(() => {
    if (readAt === undefined) return;
    const changed = mark !== null && mark !== asked.current;
    if (!changed && !unread.current) return;
    if (changed) asked.current = mark;
    unread.current = false;
    const queryKey = resultBoardQueryKeys.root(owner);
    const reading = changed
      ? client.invalidateQueries({ queryKey }, { throwOnError: true })
      : client.refetchQueries({ queryKey, type: 'active', stale: true }, { throwOnError: true });
    reading.catch(() => {
      unread.current = true;
    });
  }, [mark, readAt, client, owner]);
}
