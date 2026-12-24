/**
 * @module 책임: 결과를 읽는 동안의 판과 칸 뼈대를 그린다. 펼침판은 주소를 읽어야 서므로 정적으로 미리 그리는 첫 그림에는 쓸 수 없다. 같은 자리
 * 이름(`data-slot`)을 달아 판의 배치와 칸의 크기를 그대로 받고, 다 읽은 뒤에도 칸이 움직이지 않는다.
 */
import type { ReactNode } from 'react';

import { MultiBusinessPickerSkeleton } from '@/entities/business-picker/components/multi-business-picker';
import { BoardScreen } from '@/shared/ui/expand-board/board-layout';
import type { TileTone } from '@/shared/ui/expand-board/board-tile';
import { FaceSkeleton } from '@/shared/ui/expand-board/tile-skeleton';
import { Skeleton } from '@/shared/ui/skeleton';

import { BoardHeaderRow } from './board-header-row';

export function BoardSkeleton({ children }: { readonly children: ReactNode }) {
  return (
    <BoardScreen
      header={
        <BoardHeaderRow
          period={<Skeleton className='h-9 w-76 rounded-control' />}
          picker={<MultiBusinessPickerSkeleton mode='account' />}
        />
      }
    >
      <div data-slot='expand-board' aria-busy='true'>
        {children}
      </div>
    </BoardScreen>
  );
}

export function TileSkeleton({ title, tone }: { readonly title: string; readonly tone: TileTone }) {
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
