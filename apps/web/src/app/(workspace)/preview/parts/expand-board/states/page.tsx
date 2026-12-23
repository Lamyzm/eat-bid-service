/**
 * @module 책임: 펼침판 미리보기의 셋째 판(`/preview/parts/expand-board/states`) — 늦게 오는 칸, 실패한 칸, 긴 이름, 빈 칸 — 을 한 화면에
 * 세운다(#1236). 한 칸이 늦거나 실패해도 다른 칸이 그대로 눌리는지 여기서 본다.
 */
import {
  BoardCell,
  BoardColumn,
  BoardRow,
  BoardScreen
} from '@/shared/ui/expand-board/board-layout';
import { ExpandBoard } from '@/shared/ui/expand-board/expand-board';
import { constructMetadata } from '@/shell/site/metadata';

import { EmptyTile } from './_components/empty-tile';
import { FailedFace, SlowFace } from './_components/server-faces';
import { FailedFullTile, LongNameTile, PlainTile, SlowFullTile } from './_components/state-tiles';

export const metadata = constructMetadata({ title: '부품 미리보기 · 펼침판 상태' });

export default function ExpandBoardStatesPreviewPage() {
  return (
    <BoardScreen>
      <ExpandBoard label='상태 판'>
        <BoardColumn share={1}>
          <BoardRow share={1}>
            <BoardCell
              share={1}
              tile={
                <PlainTile id='slow-face' title='늦게 오는 칸' tone='teal'>
                  <SlowFace />
                </PlainTile>
              }
            />
            <BoardCell
              share={1}
              tile={
                <PlainTile id='failed-face' title='불러오지 못한 칸' tone='blue'>
                  <FailedFace />
                </PlainTile>
              }
            />
            <BoardCell share={1} tile={<EmptyTile />} />
          </BoardRow>
          <BoardRow share={1}>
            <BoardCell share={1} tile={<SlowFullTile />} />
            <BoardCell share={1} tile={<FailedFullTile />} />
            <BoardCell share={1} tile={<LongNameTile />} />
          </BoardRow>
        </BoardColumn>
      </ExpandBoard>
    </BoardScreen>
  );
}
