/** @module 책임: `eatbid 값이었다면 낙찰` 칸을 판에 놓는다 — 펼칠 것이 있는지, 펼친 내용을 미리 받기. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/home/_components/read-face';
import { useHome } from '@/app/(workspace)/home/_hooks/use-home';
import { useOpenMonth } from '../hooks/use-picked-month';
import { missedView } from '../utils/present-missed';
import { MISSED_TILE } from '../utils/tile';
import { MissedFace } from './missed-face';
import { MissedFaceSkeleton } from './missed-skeleton';
// 펼친 모습에만 쓴다. 펼친 내용의 파일에서 부르면 서버가 보낸 HTML에 실리지 않아, 펼친 채 새로고침할 때 화면이 한 번 밀린다.
import './missed.css';
import '@/entities/value-method/components/year-pairs.css';

const MissedFull = lazyFull(() => import('./missed-full'));

export function MissedTile() {
  const state = useHome();
  const openMonth = useOpenMonth();
  const view = state.kind === 'ready' ? missedView(state.value) : null;
  return (
    <BoardTile
      {...MISSED_TILE}
      phoneFlow
      skeleton={<MissedFaceSkeleton />}
      onIntent={MissedFull.preload}
      full={
        state.kind === 'ready' && view?.kind === 'counted' ? (
          <MissedFull wins={view.wins} winsRefreshing={state.refreshing} />
        ) : null
      }
    >
      <ReadFace state={state} skeleton={<MissedFaceSkeleton />}>
        {(home) => <MissedFace view={missedView(home)} onPick={openMonth} />}
      </ReadFace>
    </BoardTile>
  );
}
