/**
 * @module 책임: 공고 상세의 칸이 읽기 상태(받는 중, 받음, 실패)마다 보일 모습을 고른다. 조건이나 사업장을 바꿔 새 숫자를 받는 동안에는 앞 숫자를 흐리게 남긴다. 접힌
 * 칸과 펼친 칸이 같은 모습으로 기다린다.
 */
import type { ReactNode } from 'react';

import { ReadFailure } from '@/shared/ui/empty-state';
import { FaceSkeleton } from '@/shared/ui/expand-board/tile-skeleton';

import type { ReadState } from '../_utils/read-state';

/** 상자를 만들지 않아(`contents`) 안쪽 배치는 감싸기 전과 같다. */
const WAITING = 'contents *:transition-opacity aria-busy:*:opacity-60';

export function ReadFace<Value>({
  state,
  skeleton = <FaceSkeleton />,
  children
}: {
  readonly state: ReadState<Value>;
  /** 펼친 칸은 제 뼈대를 준다. */
  readonly skeleton?: ReactNode;
  readonly children: (value: Value) => ReactNode;
}) {
  if (state.kind === 'pending') return skeleton;
  if (state.kind === 'ready')
    return (
      <div aria-busy={state.refreshing} className={WAITING}>
        {children(state.value)}
      </div>
    );
  // 펼침판이 실패한 칸에 거는 자리와 색(`data-failed`)을 그대로 쓴다. 받기에 실패한 칸과 읽기에 실패한 칸이 같은 모습이다.
  return (
    <div data-failed='read-failed'>
      <ReadFailure subject='내용' onRetry={state.retry} />
    </div>
  );
}
