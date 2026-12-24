/** @module 책임: 접은 칸을 읽기 상태(받는 중·받음·실패)로 갈라 그리고, 받았지만 보일 숫자가 없는 칸의 모습(`EmptyFace`)도 정한다. 칸 폴더는 숫자가 있을 때의 모습만 쓴다. */
import type { ReactNode } from 'react';

import { ReadFailure } from '@/shared/ui/empty-state';
import { TileCaption, TileNumber } from '@/shared/ui/expand-board/tile-face';
import { Skeleton } from '@/shared/ui/skeleton';

import type { ReadState } from '../_utils/read-state';

export function ReadFace<Value>({
  state,
  size,
  children
}: {
  readonly state: ReadState<Value>;
  /** 숫자 대신 이름이 서는 칸이다. 이름은 줄 높이가 달라 막대도 그 크기로 둔다. */
  readonly size?: 'name';
  readonly children: (value: Value) => ReactNode;
}) {
  switch (state.kind) {
    case 'pending':
      return <PendingFace size={size} />;
    case 'failed':
      // 펼침판이 실패한 칸에 거는 자리와 색(`data-failed`)을 그대로 쓴다. 받기에 실패한 칸과 읽기에 실패한 칸이 같은 모습이다.
      return (
        <div data-failed='read-failed'>
          <ReadFailure subject='내용' onRetry={state.retry} />
        </div>
      );
    case 'ready':
      return children(state.value);
  }
}

/** 숫자와 설명의 자리에 막대를 둔다. 읽은 뒤와 같은 자리 이름(`data-slot`)을 써서, 옆으로 밀려나 숫자만 남는 칸에서도 제목이 움직이지 않는다. */
function PendingFace({ size }: { readonly size?: 'name' }) {
  return (
    <>
      <div data-slot='tile-number' data-size={size}>
        <Skeleton className='inline-block h-[0.8em] w-24 bg-tile-line align-baseline' />
      </div>
      <div data-slot='tile-caption'>
        <Skeleton className='inline-block h-[0.8em] w-1/2 bg-tile-line align-baseline' />
      </div>
    </>
  );
}

/** 숫자 자리에 `–`를 두고, 왜 비었는지 한 줄로 말한다. */
export function EmptyFace({ children }: { readonly children: ReactNode }) {
  return (
    <>
      <TileNumber>
        <span aria-hidden>–</span>
        <span className='sr-only'>아직 없음</span>
      </TileNumber>
      <TileCaption>{children}</TileCaption>
    </>
  );
}
