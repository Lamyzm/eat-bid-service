/**
 * @module 책임: 펼침판 미리보기의 셋째 판(`/preview/parts/expand-board/states`) — 늦게 오는 칸, 실패한 칸, 긴 이름, 빈 칸, 펼칠 수 없는
 * 칸 — 을 한 화면에 세운다(#1236). 한 칸이 늦거나 실패해도 다른 칸이 그대로 눌리는지 여기서 본다. 실패한 칸은 가장 긴 제목을 달아, 휴대폰 반 폭 칸에서도 `다시 시도`가 다 보이는지
 * 함께 본다.
 */
import {
  BoardCell,
  BoardColumn,
  BoardRow,
  BoardScreen
} from '@/shared/ui/expand-board/board-layout';
import { ExpandBoard } from '@/shared/ui/expand-board/expand-board';
import { constructMetadata } from '@/shell/site/metadata';

import { FailedFullTile, SlowFullTile } from './_components/broken-full-tiles';
import { EmptyTile } from './_components/empty-tile';
import { LongNameTile } from './_components/long-name-tile';
import { SampleFrame } from './_components/sample-frame';
import { FailedFace, SlowFace } from './_components/server-faces';
import { NoValueTile, StartTile } from './_components/start-tile';

export const metadata = constructMetadata({ title: '부품 미리보기 · 펼침판 상태' });

export default function ExpandBoardStatesPreviewPage() {
  return (
    <BoardScreen>
      <ExpandBoard label='상태 판'>
        <BoardColumn share={9}>
          <BoardCell share={3} phone='tall' tile={<StartTile />} />
          <BoardCell share={2} phone='full' tile={<NoValueTile />} />
        </BoardColumn>
        <BoardColumn share={17}>
          <BoardRow share={1}>
            <BoardCell
              share={1}
              tile={
                <SampleFrame id='slow-face' title='늦게 오는 칸' tone='teal'>
                  <SlowFace />
                </SampleFrame>
              }
            />
            <BoardCell
              share={1}
              tile={
                <SampleFrame id='failed-face' title='놓쳤지만 eatbid면 낙찰' tone='grey'>
                  <FailedFace />
                </SampleFrame>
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
