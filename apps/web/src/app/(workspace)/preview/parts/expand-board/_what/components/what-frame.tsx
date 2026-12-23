/** @module 책임: `놓쳤지만 eatbid면 낙찰` 칸의 client 껍데기다. 펼친 모습은 칸을 열 때 받는다. */
'use client';

import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { LazyTile, type TileFrameProps } from '@/shared/ui/expand-board/lazy-tile';

const WhatFull = lazyFull(() => import('./what-full'));

export function WhatFrame(tile: TileFrameProps) {
  return <LazyTile {...tile} full={WhatFull} />;
}
