/** @module 책임: `경남 육류 낙찰률` 칸의 client 껍데기다. 펼친 모습은 칸을 열 때 받는다. */
'use client';

import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { LazyTile, type TileFrameProps } from '@/shared/ui/expand-board/lazy-tile';

const RegionFull = lazyFull(() => import('./region-full'));

export function RegionFrame(tile: TileFrameProps) {
  return <LazyTile {...tile} full={RegionFull} />;
}
