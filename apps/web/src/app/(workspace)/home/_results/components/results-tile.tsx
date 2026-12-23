/** @module 책임: `이번 달 낙찰` 칸을 판에 놓는다 — 펼칠 것이 있는지, 펼친 내용을 미리 받기. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/home/_components/read-face';
import { useHome } from '@/app/(workspace)/home/_hooks/use-home';
import { resultsView } from '../utils/month-results';
import { ResultsFace } from './results-face';

const ResultsFull = lazyFull(() => import('./results-full'));

export function ResultsTile() {
  const state = useHome();
  const home = state.kind === 'ready' ? state.value : null;
  return (
    <BoardTile
      id='results'
      title='이번 달 낙찰'
      fullTitle='날짜별 내 결과'
      tone='grey'
      onIntent={ResultsFull.preload}
      full={
        home !== null && resultsView(home).kind === 'month' ? <ResultsFull home={home} /> : null
      }
    >
      <ReadFace state={state}>{(value) => <ResultsFace home={value} />}</ReadFace>
    </BoardTile>
  );
}
