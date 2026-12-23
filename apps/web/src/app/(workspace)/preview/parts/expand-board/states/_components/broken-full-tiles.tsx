/**
 * @module 책임: 펼친 내용이 늦게 오거나 처음 한 번 받지 못하는 칸의 표본을 그린다. 여기서만 `LazyTile` 대신 `BoardTile`에 직접 넘긴다 — 칸에 손을 올릴 때 미리
 * 받아 버리면 늦음과 실패가 보이지 않는다.
 */
'use client';

import type { ElapsedMilliseconds } from '@eatbid/domain';

import { requestBudget } from '@/shared/lib/time-policy';
import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { TileCaption, TileNumber } from '@/shared/ui/expand-board/tile-face';

const SLOW: ElapsedMilliseconds = requestBudget.serverRead;

const loadSample = () => import('./sample-full');

const SlowFull = lazyFull(async () => {
  await new Promise((resolve) => setTimeout(resolve, SLOW));
  return loadSample();
});

let asked = false;
const FailsOnceFull = lazyFull(async () => {
  if (!asked) {
    asked = true;
    throw new Error('미리 보기: 펼친 내용을 받지 못했을 때');
  }
  return loadSample();
});

export function SlowFullTile() {
  return (
    <BoardTile id='slow-full' title='늦게 펼쳐지는 칸' tone='sky' full={<SlowFull />}>
      <TileNumber unit='건'>12</TileNumber>
      <TileCaption>펼치면 3초 뒤에 내용이 옵니다</TileCaption>
    </BoardTile>
  );
}

export function FailedFullTile() {
  return (
    <BoardTile
      id='failed-full'
      title='펼친 내용을 받지 못한 칸'
      tone='grey'
      full={<FailsOnceFull />}
    >
      <TileNumber unit='건'>12</TileNumber>
      <TileCaption>다시 시도하면 받아집니다</TileCaption>
    </BoardTile>
  );
}
