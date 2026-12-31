/**
 * @module 책임: 내 순위가 아직 없는 계정에서 `낙찰 1위 업체` 자리에 서는 `오늘 전국 1위` 칸을 그린다. 공개된 개찰 결과라 사업장이나 이용권이 없어도
 * 보인다(PDR-0038 결정 4).
 */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { TileBeside, TileFigure } from '@/shared/ui/expand-board/tile-face';

import { EmptyFace } from '@/app/(workspace)/home/_components/empty-face';
import { ReadFace } from '@/app/(workspace)/home/_components/read-face';
import { useUnread } from '@/app/(workspace)/home/_hooks/use-unread';
import { useTodayWinners, winnersBuilt } from '../hooks/use-today-winners';
import { todayWinnersView, type TodayWinnersView } from '../utils/present-today-winners';
import { RANK_TILE } from '../utils/tile';
import { GhostRankBars } from './rank-bar';
import { RankFace } from './rank-face';

export function TodayWinnersTile() {
  const state = useTodayWinners();
  const { lanes: unreadLanes } = useUnread(
    state.kind === 'ready' ? winnersBuilt(state.value) : null
  );
  return (
    <BoardTile {...RANK_TILE} title='오늘 전국 1위' full={null}>
      <ReadFace state={state}>
        {(read) => <TodayWinnersFace view={todayWinnersView(read, unreadLanes)} />}
      </ReadFace>
    </BoardTile>
  );
}

function TodayWinnersFace({ view }: { readonly view: TodayWinnersView }) {
  switch (view.kind) {
    case 'no-results':
      return (
        <TileBeside
          figure={
            <TileFigure>
              <GhostRankBars />
            </TileFigure>
          }
        >
          <EmptyFace>{view.caption}</EmptyFace>
        </TileBeside>
      );
    case 'ranked':
      return <RankFace first={view.first} caption={view.caption} rows={view.rows} />;
  }
}
