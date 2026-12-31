/** @module 책임: 공고 상세를 읽는 동안의 판과 칸 뼈대를 그린다. 읽은 뒤와 같은 자리 이름(`data-slot`)과 머리 줄을 써서 다 읽어도 칸이 움직이지 않는다. */
import type { ReactNode } from 'react';

import { BoardScreen } from '@/shared/ui/expand-board/board-layout';
import type { TileTone } from '@/shared/ui/expand-board/board-tile';
import { FaceSkeleton } from '@/shared/ui/expand-board/tile-skeleton';
import { Skeleton } from '@/shared/ui/skeleton';

import { AuctionHeaderRow } from './auction-header-row';

export function AuctionSkeleton({ children }: { readonly children: ReactNode }) {
  return (
    <BoardScreen
      header={
        <AuctionHeaderRow
          title={
            <>
              <span className='sr-only'>공고</span>
              <Skeleton className='h-7 w-36' />
            </>
          }
        />
      }
    >
      <div data-slot='expand-board' aria-busy='true'>
        {children}
      </div>
    </BoardScreen>
  );
}

export function AuctionTileSkeleton({
  title,
  tone,
  face = <FaceSkeleton />
}: {
  readonly title: string;
  readonly tone: TileTone;
  readonly face?: ReactNode;
}) {
  return (
    <div data-slot='board-tile' data-tile-tone={tone} className='rounded-[24px]'>
      <div data-slot='tile-body'>
        <p data-slot='tile-title'>{title}</p>
        <div data-slot='tile-face'>{face}</div>
      </div>
    </div>
  );
}
