/** @module 책임: 펼친 칸이 읽기 상태(받는 중, 받음, 실패)마다 보일 모습을 고른다. 실패는 자료 판 안에서 말하고, 왼쪽은 칸 색만 남긴다. */
import type { ReactNode } from 'react';

import { ReadFailure } from '@/shared/ui/empty-state';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';
import { Skeleton } from '@/shared/ui/skeleton';

import type { ReadState } from '../_utils/read-state';

export function ReadFull<Value>({
  state,
  title,
  children
}: {
  readonly state: ReadState<Value>;
  /** 자료 판의 제목이다. 받는 동안과 실패했을 때 선다. */
  readonly title: string;
  readonly children: (value: Value) => ReactNode;
}) {
  switch (state.kind) {
    case 'pending':
      return (
        <TileFull>
          <TileSide>
            <Skeleton className='min-h-0 flex-1 bg-tile-track' />
          </TileSide>
          <TileSheet title={title}>
            <Skeleton className='h-80 w-full' />
          </TileSheet>
        </TileFull>
      );
    case 'failed':
      return (
        <TileFull>
          <TileSide>{null}</TileSide>
          <TileSheet title={title}>
            <ReadFailure subject={title} onRetry={state.retry} />
          </TileSheet>
        </TileFull>
      );
    case 'ready':
      return (
        <div
          aria-busy={state.refreshing}
          className='contents *:transition-opacity aria-busy:*:opacity-60'
        >
          {children(state.value)}
        </div>
      );
  }
}
