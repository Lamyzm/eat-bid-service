/** @module 책임: `이번 달 낙찰` 칸을 판에 놓는다 — 펼칠 것이 있는지, 펼친 내용을 미리 받기. */
'use client';

import { useMemo } from 'react';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/home/_components/read-face';
import { useHome } from '@/app/(workspace)/home/_hooks/use-home';
import { resultsView } from '../utils/month-results';
import { resultDots } from '../utils/read-dots';
import { RESULTS_TILE } from '../utils/tile';
import { ResultsFace } from './results-face';

const ResultsFull = lazyFull(() => import('./results-full'));

export function ResultsTile() {
  const state = useHome();
  const days =
    state.kind === 'ready' && state.value.thisMonth.kind === 'rows'
      ? state.value.thisMonth.days
      : undefined;
  const dots = useMemo(() => (days === undefined ? undefined : resultDots(days)), [days]);
  return (
    <BoardTile
      {...RESULTS_TILE}
      fullTitle='날짜별 내 결과'
      onIntent={ResultsFull.preload}
      dots={dots}
      full={
        state.kind === 'ready' && resultsView(state.value).kind === 'month' ? (
          <ResultsFull home={state.value} refreshing={state.refreshing} />
        ) : null
      }
    >
      <ReadFace state={state}>{(value) => <ResultsFace home={value} />}</ReadFace>
    </BoardTile>
  );
}
