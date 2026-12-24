/** @module 책임: `그달 낙찰` 칸을 판에 놓는다. 제목은 고른 기간을 따른다(`11월 낙찰`, `2026년 낙찰`). */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/results/_components/read-face';
import { useBoardBusinesses } from '@/app/(workspace)/results/_hooks/use-board-businesses';
import { usePeriod } from '@/app/(workspace)/results/_hooks/use-period';
import { usePickedPeriods } from '@/app/(workspace)/results/_hooks/use-periods';
import { periodName, periodTitle } from '@/app/(workspace)/results/_utils/period';
import { winsView } from '../utils/present-wins';
import { WINS_TILE } from '../utils/tile';
import { WinsFace } from './wins-face';

const WinsFull = lazyFull(() => import('./wins-full'));

export function WinsTile() {
  const state = usePickedPeriods();
  const { period } = usePeriod();
  const { nameOf } = useBoardBusinesses();
  const view = state.kind === 'ready' ? winsView(state.value, nameOf) : null;
  return (
    <BoardTile
      {...WINS_TILE}
      title={`${periodName(period)} 낙찰`}
      onIntent={WinsFull.preload}
      full={
        state.kind === 'pending' ? (
          <WinsFull view={null} />
        ) : view?.kind === 'counted' ? (
          <WinsFull view={view} />
        ) : null
      }
    >
      <ReadFace state={state}>
        {(response) => (
          <WinsFace
            view={winsView(response, nameOf)}
            since={period.kind === 'all' ? periodTitle(period) : null}
          />
        )}
      </ReadFace>
    </BoardTile>
  );
}
