/**
 * @module 책임: 내 순위가 아직 없는 계정에서 `낙찰 1위 업체` 자리에 서는 `오늘 전국 낙찰 1위` 칸을 그린다. 공개된 개찰 결과라 사업장이나 이용권이 없어도
 * 보인다(PDR-0038 결정 4).
 */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';
import { FlowText } from '@/shared/ui/flow-number';
import { ChangedText } from '@/shared/ui/changed-text';

import { EmptyFace } from '@/app/(workspace)/home/_components/empty-face';
import { ReadFace } from '@/app/(workspace)/home/_components/read-face';
import { useUnread } from '@/app/(workspace)/home/_hooks/use-unread';
import { useTodayWinners, winnersBuilt } from '../hooks/use-today-winners';
import { todayWinnersView, type TodayWinnersView } from '../utils/present-today-winners';
import { RANK_TILE } from '../utils/tile';
import { GhostRankBars, RankLines } from './rank-bar';

export function TodayWinnersTile() {
  const state = useTodayWinners();
  const { lanes: unreadLanes } = useUnread(
    state.kind === 'ready' ? winnersBuilt(state.value) : null
  );
  return (
    <BoardTile {...RANK_TILE} title='오늘 전국 낙찰 1위' full={null}>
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
        <>
          <EmptyFace>{view.caption}</EmptyFace>
          <TileFigure>
            <GhostRankBars />
          </TileFigure>
        </>
      );
    case 'ranked':
      return (
        <>
          <TileNumber size='name'>
            <ChangedText>{view.first}</ChangedText>
          </TileNumber>
          <TileCaption>
            <FlowText>{view.caption}</FlowText>
          </TileCaption>
          <TileFigure>
            <RankLines rows={view.rows} />
          </TileFigure>
        </>
      );
  }
}
