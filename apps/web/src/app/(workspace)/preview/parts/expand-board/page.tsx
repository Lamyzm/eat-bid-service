/**
 * @module 책임: 펼침판 미리보기(`/preview/parts/expand-board`) — 시안 홈과 같은 칸 여섯의 배치 — 를 조립한다. 칸 하나는 폴더 하나이고, 폴더를 지우면
 * 여기서 그 칸의 줄만 지운다(#1236).
 */
import {
  BoardCell,
  BoardColumn,
  BoardRow,
  BoardScreen
} from '@/shared/ui/expand-board/board-layout';
import { ExpandBoard } from '@/shared/ui/expand-board/expand-board';
import { constructMetadata } from '@/shell/site/metadata';

import { ClockTile } from './_clock/components/clock-tile';
import { MapTile } from './_map/components/map-tile';
import { NoticesTile } from './_notices/components/notices-tile';
import { RankTile } from './_rank/components/rank-tile';
import { ResultsTile } from './_results/components/results-tile';
import { WhatTile } from './_what/components/what-tile';

export const metadata = constructMetadata({ title: '부품 미리보기 · 펼침판' });

export default function ExpandBoardPreviewPage() {
  return (
    <BoardScreen>
      <ExpandBoard label='홈 판'>
        <BoardCell share={9} phone='tall' tile={<ClockTile />} />
        <BoardColumn share={15}>
          <BoardRow share={53}>
            <BoardCell share={8} phone='full' tile={<ResultsTile />} />
            <BoardCell share={7} tile={<MapTile />} />
          </BoardRow>
          <BoardRow share={47}>
            <BoardCell share={5} tile={<WhatTile />} />
            <BoardCell share={5} tile={<RankTile />} />
            <BoardCell share={5} tile={<NoticesTile />} />
          </BoardRow>
        </BoardColumn>
      </ExpandBoard>
    </BoardScreen>
  );
}
