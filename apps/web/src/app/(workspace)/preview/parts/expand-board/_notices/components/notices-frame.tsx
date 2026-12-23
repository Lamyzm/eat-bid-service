/** @module 책임: `오늘 올라온 공고` 칸의 client 껍데기다. 펼친 모습은 칸을 열 때 받는다. */
'use client';

import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { LazyTile, type TileFrameProps } from '@/shared/ui/expand-board/lazy-tile';

const NoticesFull = lazyFull(() => import('./notices-full'));

export function NoticesFrame(tile: TileFrameProps) {
  return <LazyTile {...tile} full={NoticesFull} />;
}
