/** @module 책임: `아깝게 낙찰받지 못한 공고` 칸을 판에 놓는다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/results/_components/read-face';
import { WideWait } from '@/app/(workspace)/results/_components/wide-full';
import { usePeriod } from '@/app/(workspace)/results/_hooks/use-period';
import { usePickedPeriods } from '@/app/(workspace)/results/_hooks/use-periods';
import { nearView } from '../utils/present-near';
import { AXIS_UNIT } from '../utils/scatter';
import { NEAR_TILE } from '../utils/tile';
import { NearFace } from './near-face';

const NearFull = lazyFull(() => import('./near-full'));

export function NearTile() {
  const state = usePickedPeriods();
  const { period } = usePeriod();
  const nearMiss = state.kind === 'ready' ? state.value.nearMiss?.total : null;
  const isEmpty = state.kind === 'ready' && nearView(state.value).kind === 'empty';
  return (
    <BoardTile
      {...NEAR_TILE}
      onIntent={NearFull.preload}
      full={
        state.kind === 'failed' || isEmpty || nearMiss === undefined ? null : (
          <WideWait layout='duo'>
            <NearFull nearMiss={nearMiss} />
          </WideWait>
        )
      }
    >
      <ReadFace state={state}>
        {(response) => <NearFace view={nearView(response)} unit={AXIS_UNIT[period.kind]} />}
      </ReadFace>
    </BoardTile>
  );
}
