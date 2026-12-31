/** @module 책임: `이번 달 낙찰` 칸을 판에 놓는다 — 펼칠 것이 있는지, 펼친 내용을 미리 받기. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { useTilePick } from '@/shared/ui/expand-board/use-tile-pick';

import { ReadFace } from '@/app/(workspace)/home/_components/read-face';
import { useHome } from '@/app/(workspace)/home/_hooks/use-home';
import { useUnread } from '@/app/(workspace)/home/_hooks/use-unread';
import { homeBuilt } from '@/app/(workspace)/home/_utils/refresh-mark';
import { resultsView } from '../utils/month-results';
import { RESULTS_TILE } from '../utils/tile';
import { ResultsFace } from './results-face';
// 펼친 모습에만 쓴다. 펼친 내용의 파일에서 부르면 서버가 보낸 HTML에 실리지 않아, 펼친 채 새로고침할 때 화면이 한 번 밀린다.
import './results.css';

const ResultsFull = lazyFull(() => import('./results-full'));

export function ResultsTile() {
  const state = useHome();
  const home = state.kind === 'ready' ? state.value : null;
  const { lanes: unreadLanes } = useUnread(home === null ? null : homeBuilt(home));
  const { picked, pick } = useTilePick(RESULTS_TILE.id);
  return (
    <BoardTile
      {...RESULTS_TILE}
      phoneFlow
      fullTitle='날짜별 내 결과'
      onIntent={ResultsFull.preload}
      full={
        state.kind === 'ready' && resultsView(state.value).kind === 'month' ? (
          <ResultsFull
            home={state.value}
            unreadLanes={unreadLanes}
            refreshing={state.refreshing}
            firstPick={picked}
          />
        ) : null
      }
    >
      <ReadFace state={state}>
        {(value) => <ResultsFace home={value} unreadLanes={unreadLanes} onPick={pick} />}
      </ReadFace>
    </BoardTile>
  );
}
