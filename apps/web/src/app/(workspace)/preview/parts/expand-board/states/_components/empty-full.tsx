/** @module 책임: 보일 자료가 없는 칸의 펼친 모습을 공용 빈 상태로 그린다. */
import { EmptyState } from '@/shared/ui/empty-state';
import { TileNumber } from '@/shared/ui/expand-board/tile-face';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';

export default function EmptyFull() {
  return (
    <TileFull>
      <TileSide>
        <TileNumber unit='건'>0</TileNumber>
      </TileSide>
      <TileSheet title='낙찰'>
        <EmptyState title='이번 달 낙찰이 없어요' />
      </TileSheet>
    </TileFull>
  );
}
