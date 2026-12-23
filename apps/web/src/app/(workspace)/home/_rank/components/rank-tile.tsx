/** @module 책임: `낙찰 1위 업체` 칸을 판에 놓는다 — 펼칠 것이 있는지, 펼친 내용과 그 자료를 미리 받기. 이 칸은 순위 응답만 보므로 홈 집계가 실패해도 선다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/home/_components/read-face';
import { useHomeBusinesses } from '@/app/(workspace)/home/_hooks/use-home-businesses';
import { usePrepareRace, useRanking } from '../hooks/use-ranking';
import { rankView } from '../utils/present-ranking';
import { RANK_TILE } from '../utils/tile';
import { RankFace } from './rank-face';

const RankFull = lazyFull(() => import('./rank-full'));

export function RankTile() {
  const state = useRanking();
  const { nameOf } = useHomeBusinesses();
  const prepare = usePrepareRace();
  const ranked = state.kind === 'ready' && rankView(state.value, nameOf).kind === 'ranked';
  return (
    <BoardTile
      {...RANK_TILE}
      fullTitle='가장 많이 낙찰받은 업체'
      onIntent={() => {
        RankFull.preload();
        if (ranked) prepare();
      }}
      full={ranked ? <RankFull /> : null}
    >
      <ReadFace state={state}>
        {(ranking) => <RankFace view={rankView(ranking, nameOf)} />}
      </ReadFace>
    </BoardTile>
  );
}
