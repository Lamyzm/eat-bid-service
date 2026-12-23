/** @module 책임: `낙찰 1위 업체` 칸의 client 껍데기다. 펼친 모습은 칸을 열 때 받는다. */
'use client';

import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { LazyTile, type TileFrameProps } from '@/shared/ui/expand-board/lazy-tile';

const RankFull = lazyFull(() => import('./rank-full'));

export function RankFrame(tile: TileFrameProps) {
  return <LazyTile {...tile} full={RankFull} />;
}
