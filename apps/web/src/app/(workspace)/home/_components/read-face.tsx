/** @module 책임: 칸의 기본 모습을 읽기 상태(받는 중·받음·실패)로 갈라 그린다. 칸 폴더는 받은 뒤의 모습만 쓴다. */
'use client';

import { useState, type ReactNode } from 'react';

import { ReadFailure } from '@/shared/ui/empty-state';
import { FaceSkeleton } from '@/shared/ui/expand-board/tile-skeleton';

import type { ReadState } from '../_utils/read-state';
import { Refreshing } from './refreshing';

export function ReadFace<Value>({
  state,
  children
}: {
  readonly state: ReadState<Value>;
  readonly children: (value: Value) => ReactNode;
}) {
  const [hasWaited, setWaited] = useState(state.kind === 'pending');
  if (!hasWaited && state.kind === 'pending') setWaited(true);
  switch (state.kind) {
    case 'pending':
      return <FaceSkeleton />;
    case 'failed':
      // 펼침판이 실패한 칸에 거는 자리와 색(`data-failed`)을 그대로 쓴다. 받기에 실패한 칸과 읽기에 실패한 칸이 같은 모습이다.
      return (
        <div data-failed='read-failed'>
          <ReadFailure subject='내용' onRetry={state.retry} />
        </div>
      );
    case 'ready':
      return (
        <Refreshing active={state.refreshing} isArrival={hasWaited}>
          {children(state.value)}
        </Refreshing>
      );
  }
}
