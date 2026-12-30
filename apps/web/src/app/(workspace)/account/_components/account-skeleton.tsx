/**
 * @module 책임: 내 계정을 읽는 동안의 판과 칸 뼈대를 그린다. 펼침판은 주소를 읽어야 서므로 정적으로 미리 그리는 첫 그림에는 쓸 수 없다. 같은 자리 이름
 * (`data-slot`)을 달아 판의 배치와 칸의 크기를 그대로 받는다.
 */
import type { ReactNode } from 'react';

import { BoardScreen } from '@/shared/ui/expand-board/board-layout';
import type { TileTone } from '@/shared/ui/expand-board/board-tile';
import { FaceSkeleton } from '@/shared/ui/expand-board/tile-skeleton';

import { AccountHeader } from './account-header';

export function AccountSkeleton({ children }: { readonly children: ReactNode }) {
  return (
    <BoardScreen header={<AccountHeader />}>
      <div data-slot='expand-board' aria-busy='true'>
        {children}
      </div>
    </BoardScreen>
  );
}

export function AccountTileSkeleton({
  title,
  tone
}: {
  readonly title: string;
  readonly tone: TileTone;
}) {
  return (
    <div data-slot='board-tile' data-tile-tone={tone} className='rounded-[24px]'>
      <div data-slot='tile-body'>
        <p data-slot='tile-title'>{title}</p>
        <div data-slot='tile-face'>
          <FaceSkeleton />
        </div>
      </div>
    </div>
  );
}
