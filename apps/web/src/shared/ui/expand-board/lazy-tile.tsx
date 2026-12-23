/**
 * @module 책임: 펼친 내용을 열 때 받는 칸(`LazyTile`)을 그린다. 미리 받기·받는 동안·실패·다시 시도가 이미 이어져 있어 칸 폴더는 기본 모습과 펼친 모습만
 * 쓴다.
 */
'use client';

import { BoardTile, type BoardTileProps } from './board-tile';
import type { LazyFull } from './lazy-full';

/** 칸 폴더의 client 껍데기가 서버에서 받는 것이다. 펼친 내용과 미리 받기는 껍데기가 `LazyTile`로 잇는다. 펼치지 않는 칸은 껍데기 없이 `BoardTile`을 바로 쓴다. */
export type TileFrameProps = Omit<BoardTileProps, 'full' | 'onIntent'>;

type LazyTileProps<Props> = TileFrameProps & {
  /** `lazyFull(() => import('./rank-full'))`로 모듈 맨 위에서 한 번 만든 것이다. */
  readonly full: LazyFull<Props>;
} & (object extends Props // 펼친 내용이 받을 값이 있으면 빠뜨리지 못한다. 처음 화면에 실리므로 자료가 아니라 id만 준다.
    ? { readonly fullProps?: Props }
    : { readonly fullProps: Props });

/** 기본 모습은 서버가 그려 `children`으로 넘긴다 — 그래야 그림 코드가 처음 화면의 JS에 실리지 않는다. */
export function LazyTile<Props extends object = object>({
  full: Full,
  fullProps,
  ...tile
}: LazyTileProps<Props>) {
  return <BoardTile {...tile} onIntent={Full.preload} full={<Full {...(fullProps as Props)} />} />;
}
