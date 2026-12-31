/**
 * @module 책임: 홈을 읽는 동안의 판과 칸 뼈대를 그린다. 펼침판은 주소를 읽어야 서므로 정적으로 미리 그리는 첫 그림에는 쓸 수 없다. 같은 자리 이름
 * (`data-slot`)을 달아 판의 배치와 칸의 크기를 그대로 받고, 다 읽은 뒤에도 칸이 움직이지 않는다.
 */
import type { ReactElement, ReactNode } from 'react';

import { MultiBusinessPickerSkeleton } from '@/entities/business-picker/components/multi-business-picker';
import { BoardScreen } from '@/shared/ui/expand-board/board-layout';
import type { TileTone } from '@/shared/ui/expand-board/board-tile';
import { FaceSkeleton } from '@/shared/ui/expand-board/tile-skeleton';

import { HomeHeaderRow } from './home-header-row';

export function HomeSkeleton({ children }: { readonly children: ReactNode }) {
  return (
    <BoardScreen header={<HomeHeaderRow picker={<MultiBusinessPickerSkeleton mode='account' />} />}>
      <div data-slot='expand-board' aria-busy='true'>
        {children}
      </div>
    </BoardScreen>
  );
}

export function HomeTileSkeleton({
  id,
  title,
  tone,
  face = <FaceSkeleton />
}: {
  /** 칸 전용 배치(`[data-tile='…']`)를 뼈대도 받게 하는 이름이다. */
  readonly id: string;
  readonly title: string;
  readonly tone: TileTone;
  /** 숫자 한 줄이 아닌 칸이 제 뼈대를 준다. */
  readonly face?: ReactElement;
}) {
  return (
    <div data-slot='board-tile' data-tile={id} data-tile-tone={tone} className='rounded-[24px]'>
      <div data-slot='tile-body'>
        <p data-slot='tile-title'>{title}</p>
        <div data-slot='tile-face'>
          {/* 받은 뒤의 칸과 같은 층이다. 이 층이 높이를 주지 않으면 그림 자리의 뼈대가 0px로 접혀 보이지 않는다. */}
          <div data-slot='section-boundary'>{face}</div>
        </div>
      </div>
    </div>
  );
}
