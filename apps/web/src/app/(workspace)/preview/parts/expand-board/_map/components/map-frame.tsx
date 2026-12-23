/** @module 책임: `오늘 전국 개찰` 칸의 client 껍데기다. 펼친 모습은 칸을 열 때 받는다. */
'use client';

import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { LazyTile, type TileFrameProps } from '@/shared/ui/expand-board/lazy-tile';

const MapFull = lazyFull(() => import('./map-full'));

export function MapFrame(tile: TileFrameProps) {
  return <LazyTile {...tile} full={MapFull} />;
}
