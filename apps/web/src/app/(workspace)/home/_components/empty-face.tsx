/** @module 책임: 보일 숫자가 아직 없는 칸의 기본 모습이다. 숫자 자리에 `–`를 두고 언제 나오는지 한 줄로 말한다. */
import type { ReactNode } from 'react';

import { TileCaption, TileNumber } from '@/shared/ui/expand-board/tile-face';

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
