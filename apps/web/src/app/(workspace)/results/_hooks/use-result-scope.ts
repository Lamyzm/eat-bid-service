/** @module 책임: 칸의 조회가 물을 범위(고른 사업장과 고른 기간의 달 구간)를 주소에서 한 번에 만든다. 칸마다 다른 범위를 묻지 않게 한다. */
'use client';

import { useMemo } from 'react';

import type { PrivateWorkspaceScope, ResultScope } from '@/api/account';

import { useBoardScope } from './use-board-scope';
import { usePeriod } from './use-period';
import { usePickedBusinesses } from './use-picked-businesses';

export interface OwnedResultScope {
  readonly owner: PrivateWorkspaceScope;
  readonly scope: ResultScope;
}

export function useResultScope(): OwnedResultScope {
  const { owner } = useBoardScope();
  const { span } = usePeriod();
  const { picked } = usePickedBusinesses();
  return useMemo(() => ({ owner, scope: { ...span, businessIds: picked } }), [owner, span, picked]);
}
