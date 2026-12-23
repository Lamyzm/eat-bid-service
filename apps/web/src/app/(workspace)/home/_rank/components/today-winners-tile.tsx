/**
 * @module 책임: 내 순위가 아직 없는 계정에서 `낙찰 1위 업체` 자리에 서는 `오늘 전국 낙찰 1위` 칸을 그린다. 공개된 개찰 결과라 사업장이나 이용권이 없어도
 * 보인다(PDR-0038 결정 4).
 */
'use client';

import { formatCount } from '@/shared/lib/number-format';
import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { EmptyFace } from '@/app/(workspace)/home/_components/empty-face';
import { ReadFace } from '@/app/(workspace)/home/_components/read-face';
import { useTodayWinners } from '../hooks/use-today-winners';
import { todayWinnersView, type TodayWinnersView } from '../utils/present-today-winners';
import { GhostRankBars, RankBar, RankLines } from './rank-bar';

export function TodayWinnersTile() {
  const state = useTodayWinners();
  return (
    <BoardTile id='rank' title='오늘 전국 낙찰 1위' tone='amber' full={null}>
      <ReadFace state={state}>
        {(read) => <TodayWinnersFace view={todayWinnersView(read)} />}
      </ReadFace>
    </BoardTile>
  );
}

function TodayWinnersFace({ view }: { readonly view: TodayWinnersView }) {
  switch (view.kind) {
    case 'no-results':
      return (
        <>
          <EmptyFace>개찰이 끝나면 나와요</EmptyFace>
          <TileFigure>
            <GhostRankBars />
          </TileFigure>
        </>
      );
    case 'ranked':
      return (
        <>
          <TileNumber size='name'>{view.first.name}</TileNumber>
          <TileCaption>
            개찰 결과 {formatCount(view.results)} 중 {formatCount(view.first.count)} 낙찰
          </TileCaption>
          <TileFigure>
            <RankLines>
              {view.rows.map((row) => (
                <RankBar key={row.key} row={row} />
              ))}
            </RankLines>
          </TileFigure>
        </>
      );
  }
}
