/** @module 책임: 칸의 기본 모습을 읽기 상태(받는 중·받음·실패)로 갈라 그린다. 칸 폴더는 받은 뒤의 모습만 쓴다. */
'use client';

import { useState, type ReactElement, type ReactNode } from 'react';

import { ReadFailure } from '@/shared/ui/empty-state';
import { FaceSkeleton } from '@/shared/ui/expand-board/tile-skeleton';

import type { ReadState } from '../_utils/read-state';
import { Refreshing } from './refreshing';

export function ReadFace<Value>({
  state,
  skeleton = <FaceSkeleton />,
  children
}: {
  readonly state: ReadState<Value>;
  /** 숫자 한 줄이 아닌 칸이 제 뼈대를 준다. 칸(`BoardTile`)에 준 것과 같아야 한다. */
  readonly skeleton?: ReactElement;
  readonly children: (value: Value) => ReactNode;
}) {
  const [hasWaited, setWaited] = useState(state.kind === 'pending');
  if (!hasWaited && state.kind === 'pending') setWaited(true);
  switch (state.kind) {
    case 'pending':
      return skeleton;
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
