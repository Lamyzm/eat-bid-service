/** @module 책임: `이 학교 최다 낙찰` 칸의 client 껍데기다. 펼친 모습은 칸을 열 때 받는다. */
'use client';

import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { LazyTile, type TileFrameProps } from '@/shared/ui/expand-board/lazy-tile';

const FirmsFull = lazyFull(() => import('./firms-full'));

export function FirmsFrame(tile: TileFrameProps) {
  return <LazyTile {...tile} full={FirmsFull} />;
}
