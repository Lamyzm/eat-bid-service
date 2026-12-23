/** @module 책임: 상태 판에서 펼친 내용이 제대로 오는 칸들의 client 껍데기다. 펼친 모습은 칸을 열 때 받는다. */
'use client';

import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { LazyTile, type TileFrameProps } from '@/shared/ui/expand-board/lazy-tile';

const SampleFull = lazyFull(() => import('./sample-full'));

export function SampleFrame({ firm, ...tile }: TileFrameProps & { readonly firm?: string }) {
  return <LazyTile {...tile} full={SampleFull} fullProps={{ firm }} />;
}
