/**
 * @module 책임: `낙찰 1위 업체` 칸을 판에 놓는다 — 펼칠 것이 있는지, 펼친 내용과 그 자료를 미리 받기. 이 칸은 순위 응답만 보므로 홈 집계가 실패해도 선다. 내 순위가
 * 아직 없으면 같은 자리에 오늘 전국 순위를 세운다(#1182).
 */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { useTilePick } from '@/shared/ui/expand-board/use-tile-pick';

import { ReadFace } from '@/app/(workspace)/home/_components/read-face';
import { useHomeBusinesses } from '@/app/(workspace)/home/_hooks/use-home-businesses';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';
import { usePrepareRace, useRanking } from '../hooks/use-ranking';
import { firstCaption, rankView, type RankedView } from '../utils/present-ranking';
import { RANK_TILE } from '../utils/tile';
import { RankFace } from './rank-face';
import { TodayWinnersTile } from './today-winners-tile';

const RankFull = lazyFull(() => import('./rank-full'));

export function RankTile() {
  const state = useRanking();
  const { businesses, nameOf } = useHomeBusinesses();
  if (state.kind !== 'ready') return <MyRankTile state={state} />;
  const view = rankView(state.value, (businessId) => ({
    name: nameOf(businessId),
    firmId: businesses.find((entry) => entry.businessId === businessId)?.supplierPartyId ?? null
  }));
  switch (view.kind) {
    case 'unranked':
      return <TodayWinnersTile />;
    case 'ranked':
      return <MyRankTile state={{ ...state, value: view }} />;
  }
}

function MyRankTile({ state }: { readonly state: ReadState<RankedView> }) {
  const prepare = usePrepareRace();
  const { picked, pick } = useTilePick(RANK_TILE.id);
  const ranked = state.kind === 'ready';
  return (
    <BoardTile
      {...RANK_TILE}
      phoneFlow
      fullTitle='가장 많이 낙찰받은 업체'
      onIntent={() => {
        RankFull.preload();
        if (ranked) prepare();
      }}
      full={ranked ? <RankFull firstPick={picked} /> : null}
    >
      <ReadFace state={state}>
        {({ first, rows }) => (
          <RankFace first={first.name} caption={firstCaption(first)} rows={rows} onPick={pick} />
        )}
      </ReadFace>
    </BoardTile>
  );
}
