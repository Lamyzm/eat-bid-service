/**
 * @module 책임: 펼침판 미리보기의 둘째 판(`/preview/parts/expand-board/detail`) — 화면 머리가 있고 칸이 다섯인 시안 공고 상세 배치 — 을
 * 조립한다(#1236).
 */
import {
  BoardCell,
  BoardColumn,
  BoardRow,
  BoardScreen
} from '@/shared/ui/expand-board/board-layout';
import { ExpandBoard } from '@/shared/ui/expand-board/expand-board';
import { constructMetadata } from '@/shell/site/metadata';

import { DetailHead } from './_components/detail-head';
import { FirmsTile } from './_firms/components/firms-tile';
import { PastTile } from './_past/components/past-tile';
import { RecTile } from './_rec/components/rec-tile';
import { RegionTile } from './_region/components/region-tile';
import { RosterTile } from './_roster/components/roster-tile';

export const metadata = constructMetadata({ title: '부품 미리보기 · 펼침판 상세' });

export default function ExpandBoardDetailPreviewPage() {
  return (
    <BoardScreen header={<DetailHead />}>
      <ExpandBoard label='공고 상세 판'>
        <BoardCell share={7} phone='tall' tile={<RosterTile />} />
        <BoardColumn share={17}>
          <BoardRow share={62}>
            <BoardCell share={17} phone='full' tile={<PastTile />} />
          </BoardRow>
          <BoardRow share={38}>
            <BoardCell share={6} tile={<RegionTile />} />
            <BoardCell share={5} tile={<RecTile />} />
            <BoardCell share={6} phone='full' tile={<FirmsTile />} />
          </BoardRow>
        </BoardColumn>
      </ExpandBoard>
    </BoardScreen>
  );
}
