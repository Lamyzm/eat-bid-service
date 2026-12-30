/**
 * @module 책임: 홈을 보는 동안 수집 표지를 읽다가, 보이는 숫자가 낡으면(새 결과가 반영됐거나 날이 바뀌면) 홈의 읽기를 한 번 다시 부른다(ADR 0129 결정 4).
 * 지금 그려진 읽기만 다시 부르고, 앞 숫자는 새 답이 올 때까지 그대로 둔다. 다시 읽기에 실패하면 다음 표지가 왔을 때 못 읽은 것을
 * 이어 읽는다.
 */
'use client';

import { useQueryClient } from '@tanstack/react-query';
import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';
import { useEffect, useRef } from 'react';

import { myHomeQueryKeys, myNoticeQueryKeys, resultBoardQueryKeys } from '@/api/account';

import { refreshMark } from '../_utils/refresh-mark';
import { useHomeScope } from './use-home-scope';
import { useIntakeMarks } from './use-intake-marks';

/** @param home 지금 보이는 홈이다. 아직 못 읽었으면 null이다. */
export function useHomeRefresh(home: MyHomeV2Response | null): void {
  const { scope } = useHomeScope();
  const client = useQueryClient();
  const marks = useIntakeMarks();
  const mark = home === null || marks === null ? null : refreshMark(home, marks);
  const readAt = marks?.asOf;
  const asked = useRef<string | null>(null);
  const unread = useRef(false);
  useEffect(() => {
    if (readAt === undefined) return;
    const changed = mark !== null && mark !== asked.current;
    if (!changed && !unread.current) return;
    if (changed) asked.current = mark;
    unread.current = false;
    // 홈 집계와 함께, 접은 칸의 공고 줄과 넣은 공고도 같은 때의 것이어야 칸끼리 수가 맞는다. 열린 공고의 목록은 공고 build를 따르므로 시계 칸이 다시 읽는다.
    // 새 공고가 함께 반영됐으면 넣은 공고는 그 칸이 방금 불렀다. 그 요청은 끊지 않고 기다린다.
    const roots = [
      { queryKey: myHomeQueryKeys.root(scope), cancelRefetch: true },
      { queryKey: resultBoardQueryKeys.root(scope), cancelRefetch: true },
      { queryKey: myNoticeQueryKeys.root(scope), cancelRefetch: false }
    ];
    // 실패한 뒤에는 그때 못 읽은 것만 다시 읽는다. 읽은 것까지 되풀이하면 서버가 힘들 때 요청이 네 배가 된다.
    const readings = roots.map(({ queryKey, cancelRefetch }) =>
      changed
        ? client.invalidateQueries({ queryKey }, { throwOnError: true, cancelRefetch })
        : client.refetchQueries({ queryKey, type: 'active', stale: true }, { throwOnError: true })
    );
    Promise.all(readings).catch(() => {
      unread.current = true;
    });
  }, [mark, readAt, client, scope]);
}
