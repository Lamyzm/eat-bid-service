/** @module 책임: 보일 자료가 없는 칸 표본의 client 껍데기다. 펼친 모습은 칸을 열 때 받는다. */
'use client';

import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { LazyTile, type TileFrameProps } from '@/shared/ui/expand-board/lazy-tile';

const EmptyFull = lazyFull(() => import('./empty-full'));

export function EmptyFrame(tile: TileFrameProps) {
  return <LazyTile {...tile} full={EmptyFull} />;
}
