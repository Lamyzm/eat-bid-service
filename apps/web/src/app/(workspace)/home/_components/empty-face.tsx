/** @module 책임: 보일 숫자가 아직 없는 칸의 기본 모습이다. 언제 나오는지 한 줄로 말하고, 옆으로 밀려나 글이 사라질 때만 숫자 자리에 `–`를 둔다. */
import type { ReactNode } from 'react';

import { TileCaption, TileNumber } from '@/shared/ui/expand-board/tile-face';

export function EmptyFace({ children }: { readonly children: ReactNode }) {
  return (
    <>
      <TileNumber asideOnly>
        <span aria-hidden>–</span>
        <span className='sr-only'>아직 없음</span>
      </TileNumber>
      <TileCaption>{children}</TileCaption>
    </>
  );
}
