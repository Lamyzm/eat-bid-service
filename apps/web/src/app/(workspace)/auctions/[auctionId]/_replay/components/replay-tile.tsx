/** @module 책임: 기준 사업장의 `최근 1년` 칸을 판에 놓는다. 고른 달과 오른쪽 판의 묶음을 여기서 들고 있어, 접었다 다시 펼쳐도 그대로다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { useBoard } from '@/shared/ui/expand-board/expand-board';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/auctions/[auctionId]/_components/read-face';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import { useYearView } from '../hooks/use-year-view';
import { useYearWins } from '../hooks/use-year-wins';
import { REPLAY_TILE, replayTitle } from '../utils/tile';
import { ReplayFace } from './replay-face';
import { ReplayFaceSkeleton } from './replay-skeleton';
// 펼친 내용의 파일에서 부르면 서버가 보낸 HTML에 실리지 않아, 펼친 채 새로고침할 때 화면이 한 번 밀린다.
import '@/entities/value-method/components/year-pairs.css';
import './replay.css';

const ReplayFull = lazyFull(() => import('./replay-full'));

export function ReplayTile() {
  const { standing } = useStanding();
  const view = useYearView();
  const { open } = useBoard();
  return (
    <BoardTile
      {...REPLAY_TILE}
      phoneFlow
      title={replayTitle(standing?.name ?? null)}
      skeleton={<ReplayFaceSkeleton />}
      onIntent={ReplayFull.preload}
      full={<ReplayFull view={view} />}
    >
      <ReadFace state={useYearWins()} skeleton={<ReplayFaceSkeleton />}>
        {(wins) => (
          <ReplayFace
            wins={wins}
            onPick={(month) => {
              view.pickMonth(month);
              open(REPLAY_TILE.id);
            }}
          />
        )}
      </ReadFace>
    </BoardTile>
  );
}
