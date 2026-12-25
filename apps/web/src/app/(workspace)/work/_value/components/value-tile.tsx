/** @module 책임: `eatbid 추천` 칸을 판에 놓는다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/work/_components/read-face';
import { useMethodWins } from '../hooks/use-method-wins';
import { VALUE_TILE } from '../utils/tile';
import { ValueFace } from './value-face';

const ValueFull = lazyFull(() => import('./value-full'));

export function ValueTile() {
  const state = useMethodWins();
  return (
    <BoardTile
      {...VALUE_TILE}
      fullTitle='방식별 최근 1년 낙찰'
      onIntent={ValueFull.preload}
      full={<ValueFull />}
    >
      <ReadFace state={state}>{({ methods }) => <ValueFace methods={methods} />}</ReadFace>
    </BoardTile>
  );
}
