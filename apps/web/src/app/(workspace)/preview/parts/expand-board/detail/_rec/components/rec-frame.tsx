/** @module 책임: `eatbid 값이었다면 낙찰` 칸의 client 껍데기다. 펼친 모습은 칸을 열 때 받는다. */
'use client';

import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { LazyTile, type TileFrameProps } from '@/shared/ui/expand-board/lazy-tile';

const RecFull = lazyFull(() => import('./rec-full'));

export function RecFrame(tile: TileFrameProps) {
  return <LazyTile {...tile} full={RecFull} />;
}
