/**
 * @module 책임: 홈을 보는 동안 수집 표지를 읽다가, 홈이 센 결과보다 새 결과가 반영되면 홈의 읽기를 한 번 다시 부른다(ADR 0129 결정 4). 지금 그려진 읽기만
 * 다시 부르고, 앞 숫자는 새 답이 올 때까지 그대로 둔다.
 */
'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { myHomeQueryKeys } from '@/api/account';
import { useIntakeStatus } from '@/capabilities/live-intake';

import { useHomeScope } from './use-home-scope';

/** @param countedBuildId 지금 보이는 홈이 센 결과 build다. 홈을 아직 못 읽었으면 null이다. */
export function useHomeRefresh(countedBuildId: string | null): void {
  const { scope } = useHomeScope();
  const client = useQueryClient();
  const intake = useIntakeStatus();
  const visibleBuildId = intake.kind === 'ready' ? intake.status.visible.roundSummaryBuildId : null;
  // 같은 build로 두 번 부르지 않는다. 홈이 여전히 앞 build를 답하더라도 다음 build까지 기다린다.
  const asked = useRef<string | null>(null);
  useEffect(() => {
    if (visibleBuildId === null || countedBuildId === null) return;
    if (visibleBuildId === countedBuildId || visibleBuildId === asked.current) return;
    asked.current = visibleBuildId;
    void client.invalidateQueries({ queryKey: myHomeQueryKeys.root(scope) });
  }, [visibleBuildId, countedBuildId, client, scope]);
}
