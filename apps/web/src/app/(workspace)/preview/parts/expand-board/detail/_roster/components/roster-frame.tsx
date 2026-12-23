/** @module 책임: `청솔푸드` 칸의 client 껍데기다. 펼친 모습은 칸을 열 때 받는다. */
'use client';

import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { LazyTile, type TileFrameProps } from '@/shared/ui/expand-board/lazy-tile';

const RosterFull = lazyFull(() => import('./roster-full'));

export function RosterFrame(tile: TileFrameProps) {
  return <LazyTile {...tile} full={RosterFull} />;
}
