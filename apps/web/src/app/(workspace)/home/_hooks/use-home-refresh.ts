/**
 * @module 책임: 홈을 보는 동안 수집 표지를 읽다가, 보이는 숫자가 낡으면(새 결과가 반영됐거나 날이 바뀌면) 홈의 읽기를 한 번 다시 부른다(ADR 0129 결정 4).
 * 지금 그려진 읽기만 다시 부르고, 앞 숫자는 새 답이 올 때까지 그대로 둔다.
 */
'use client';

import { useQueryClient } from '@tanstack/react-query';
import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';
import { useEffect, useRef } from 'react';

import { myHomeQueryKeys } from '@/api/account';
import { useIntakeStatus } from '@/capabilities/live-intake';

import { refreshMark } from '../_utils/refresh-mark';
import { useHomeScope } from './use-home-scope';

/** @param home 지금 보이는 홈이다. 아직 못 읽었으면 null이다. */
export function useHomeRefresh(home: MyHomeV2Response | null): void {
  const { scope } = useHomeScope();
  const client = useQueryClient();
  const intake = useIntakeStatus();
  const mark = home === null || intake.kind !== 'ready' ? null : refreshMark(home, intake.status);
  const asked = useRef<string | null>(null);
  useEffect(() => {
    if (mark === null || mark === asked.current) return;
    asked.current = mark;
    void client.invalidateQueries({ queryKey: myHomeQueryKeys.root(scope) });
  }, [mark, client, scope]);
}
