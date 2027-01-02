/** @module 책임: `품목` 칸을 판에 놓는다. */
'use client';

import type { ReactNode } from 'react';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/work/_components/read-face';
import { useNoticeSummary } from '@/app/(workspace)/work/_hooks/use-notice-summary';
import { ITEM_TILE } from '../utils/tile';
import { ItemFace } from './item-face';

const ItemFull = lazyFull(() => import('./item-full'));

/** `list`는 펼쳤을 때 오른쪽에 서는 공고 목록이다. */
export function ItemTile({ list }: { readonly list: ReactNode }) {
  const state = useNoticeSummary();
  return (
    <BoardTile {...ITEM_TILE} onIntent={ItemFull.preload} phoneFlow full={<ItemFull list={list} />}>
      <ReadFace state={state}>{(summary) => <ItemFace summary={summary} />}</ReadFace>
    </BoardTile>
  );
}
