/**
 * @module 책임: 칸의 기본 모습(`ReadFace`)과 펼친 모습(`ReadFull`)을 읽기 상태(받는 중·받음·실패)로 갈라 그리고, 앞 숫자를 둔 채 새 숫자를 받는 동안 그 자리를 흐리게
 * 한다(`Refreshing`). 칸 폴더는 받은 뒤의 모습만 쓴다.
 */
import type { ReactNode } from 'react';

import { ReadFailure } from '@/shared/ui/empty-state';
import { FaceSkeleton, FullSkeleton } from '@/shared/ui/expand-board/tile-skeleton';

import type { ReadState } from '../_utils/read-state';

export function ReadFace<Value>({
  state,
  children
}: {
  readonly state: ReadState<Value>;
  readonly children: (value: Value) => ReactNode;
}) {
  switch (state.kind) {
    case 'pending':
      return <FaceSkeleton />;
    case 'failed':
      // 펼침판이 실패한 칸에 거는 자리와 색(`data-failed`)을 그대로 쓴다. 받기에 실패한 칸과 읽기에 실패한 칸이 같은 모습이다.
      return (
        <div data-failed='read-failed'>
          <ReadFailure subject={state.subject ?? '내용'} onRetry={state.retry} />
        </div>
      );
    case 'ready':
      return <Refreshing active={state.refreshing}>{children(state.value)}</Refreshing>;
  }
}

const IGNORE = () => {};

export function ReadFull<Value>({
  state,
  children
}: {
  readonly state: ReadState<Value>;
  readonly children: (value: Value, refreshing: boolean) => ReactNode;
}) {
  switch (state.kind) {
    case 'pending':
      return <FullSkeleton onShown={IGNORE} />;
    case 'failed':
      return (
        <div data-failed='read-failed' className='grid'>
          <ReadFailure subject={state.subject ?? '내용'} onRetry={state.retry} />
        </div>
      );
    case 'ready':
      return children(state.value, state.refreshing);
  }
}

/** 상자를 만들지 않아(`contents`) 안쪽 배치는 감싸기 전과 같다. */
export function Refreshing({
  active,
  children
}: {
  readonly active: boolean;
  readonly children: ReactNode;
}) {
  return (
    <div aria-busy={active} className='contents *:transition-opacity aria-busy:*:opacity-60'>
      {children}
    </div>
  );
}
