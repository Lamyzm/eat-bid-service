/** @module 책임: 펼쳐 볼 것이 없는 칸의 표본 둘 — 사업자번호를 적는 칸과 아직 값이 없는 칸 — 을 그린다. `full`이 없어 `+`도 없고 눌러도 커지지 않는다. */
import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { TileActions, TileCaption, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { StartForm } from './start-form';

export function StartTile() {
  return (
    <BoardTile id='start' title='내 사업장' tone='blue'>
      <TileActions place='middle'>
        <StartForm />
      </TileActions>
    </BoardTile>
  );
}

export function NoValueTile() {
  return (
    <BoardTile id='no-value' title='이번 달 순위' tone='teal'>
      <TileNumber>–</TileNumber>
      <TileCaption>사업장을 추가하면 나와요</TileCaption>
    </BoardTile>
  );
}
