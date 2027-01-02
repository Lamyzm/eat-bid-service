/**
 * @module 책임: 넣을 공고를 읽는 동안의 판과 칸 뼈대를 그린다. 펼침판은 주소를 읽어야 서므로 정적으로 미리 그리는 첫 그림에는 쓸 수 없다. 같은 자리 이름
 * (`data-slot`)을 달아 판의 배치와 칸의 크기를 그대로 받고, 다 읽은 뒤에도 칸이 움직이지 않는다.
 */
import type { ReactNode } from 'react';

import { MultiBusinessPickerSkeleton } from '@/entities/business-picker/components/multi-business-picker';
import { BoardScreen } from '@/shared/ui/expand-board/board-layout';
import type { TileTone } from '@/shared/ui/expand-board/board-tile';
import { FaceSkeleton } from '@/shared/ui/expand-board/tile-skeleton';

import { NoticeHeaderRow } from './notice-header-row';

export function NoticeSkeleton({ children }: { readonly children: ReactNode }) {
  return (
    <BoardScreen
      header={<NoticeHeaderRow picker={<MultiBusinessPickerSkeleton mode='account' />} />}
    >
      <div data-slot='expand-board' aria-busy='true'>
        {children}
      </div>
    </BoardScreen>
  );
}

export function NoticeTileSkeleton({
  title,
  tone,
  isBase = false
}: {
  readonly title: string;
  readonly tone: TileTone;
  /** 늘 펼쳐 두는 목록이다. 휴대폰에서는 파란 칸 아래로 목록이 길게 서므로 다른 칸이 화면에 미리 보이지 않는다. */
  readonly isBase?: boolean;
}) {
  const tile = (
    <div data-slot='board-tile' data-tile-tone={tone} className='rounded-[24px]'>
      <div data-slot='tile-body'>
        <p data-slot='tile-title'>{title}</p>
        <div data-slot='tile-face'>
          <FaceSkeleton />
        </div>
      </div>
    </div>
  );
  return isBase ? (
    <div className='grid max-lg:min-h-svh max-lg:grid-rows-[9.75rem]'>{tile}</div>
  ) : (
    tile
  );
}
