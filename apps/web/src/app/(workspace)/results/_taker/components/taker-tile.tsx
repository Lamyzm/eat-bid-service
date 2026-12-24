/** @module 책임: `가장 많이 낙찰받은 업체` 칸을 판에 놓는다. 펼치면 제목이 고른 기간을 말한다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/results/_components/read-face';
import { useBoardBusinesses } from '@/app/(workspace)/results/_hooks/use-board-businesses';
import { usePeriod } from '@/app/(workspace)/results/_hooks/use-period';
import { periodName } from '@/app/(workspace)/results/_utils/period';
import { useWinners } from '../hooks/use-winners';
import { rankView } from '../utils/present-ranking';
import { TAKER_TILE } from '../utils/tile';
import { TakerFace } from './taker-face';

const TakerFull = lazyFull(() => import('./taker-full'));

export function TakerTile() {
  const state = useWinners();
  const { period } = usePeriod();
  const { nameOf } = useBoardBusinesses();
  return (
    <BoardTile
      {...TAKER_TILE}
      fullTitle={`${period.kind === 'all' ? '전체 기간' : periodName(period)}에 낙찰받은 업체`}
      onIntent={TakerFull.preload}
      full={
        state.kind === 'pending' ? (
          <TakerFull ranking={null} />
        ) : state.kind === 'ready' && state.value.top.length > 0 ? (
          <TakerFull ranking={state.value} />
        ) : null
      }
    >
      <ReadFace state={state} size='name'>
        {(ranking) => <TakerFace view={rankView(ranking, nameOf)} />}
      </ReadFace>
    </BoardTile>
  );
}
