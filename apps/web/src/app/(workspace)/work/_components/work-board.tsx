/**
 * @module 책임: 지금 조건의 목록 읽기 상태(읽는 중·남의 사업장·실패·목록)를 하나씩 골라 즉시 반영 판이나 그 자리 안내를 놓는다.
 *
 * 즉시 반영 hook은 목록 응답이 있어야 걸 수 있어 판(`WorkLiveBoard`)을 따로 둔다 — 한 컴포넌트에서 응답 유무로 hook을 고르면 hook 차례가
 * 렌더마다 바뀐다.
 */
'use client';

import type { ReactNode } from 'react';

import type { PrivateWorkspaceScope } from '@/api/account';
import { ForbiddenNotice } from '@/capabilities/account';
import { ReadFailure } from '@/shared/ui/empty-state';

import { useWorkConditions } from '../_filters/hooks/use-work-conditions';
import { useWorkBoard } from '../_list/hooks/use-work-board';
import { WorkLiveBoard } from './work-live-board';

export function WorkBoard({
  scope,
  pending
}: {
  readonly scope: PrivateWorkspaceScope;
  /** 첫 목록을 기다리는 동안의 자리(화면 뼈대의 판)다. */
  readonly pending: ReactNode;
}) {
  const control = useWorkConditions();
  const board = useWorkBoard(scope, control.conditions);
  switch (board.kind) {
    case 'pending':
      return pending;
    case 'forbidden':
      return <ForbiddenNotice />;
    case 'failed':
      return <ReadFailure subject='넣을 공고' />;
    case 'ready':
      return <WorkLiveBoard scope={scope} control={control} response={board.response} />;
  }
}
