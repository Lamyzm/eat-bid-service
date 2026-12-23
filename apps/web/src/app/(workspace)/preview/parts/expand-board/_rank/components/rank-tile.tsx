/** @module 책임: `낙찰 1위 업체` 칸의 기본 모습(1위 이름, 다음 순위 막대, 내 사업장 줄)을 그리고 펼친 모습을 누를 때 받게 한다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { TileCaption, TileFigure, TileList, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { BarRow } from '@/app/(workspace)/preview/parts/expand-board/_components/bar-row';
import { MY_RANK, OTHER_WINNERS, TOP_WINNER, winnerLabel } from '../utils/winners';

const RankFull = lazyFull(() => import('./rank-full'));

export function RankTile() {
  return (
    <BoardTile
      id='rank'
      title='낙찰 1위 업체'
      fullTitle='가장 많이 낙찰받은 업체'
      tone='amber'
      onIntent={RankFull.preload}
      full={<RankFull />}
    >
      <TileNumber size='name'>{TOP_WINNER.name}</TileNumber>
      <TileCaption>내가 넣은 공고에서 {TOP_WINNER.count}건</TileCaption>
      <TileFigure>
        {/* 내 사업장 줄은 순위가 밀려도 남는다. 위 목록이 남은 높이에 들어가는 만큼만 선다. */}
        <TileList>
          {OTHER_WINNERS.map((winner) => (
            <BarRow
              key={winner.name}
              label={winnerLabel(winner)}
              value={String(winner.count)}
              ratio={winner.count / TOP_WINNER.count}
            />
          ))}
        </TileList>
        <ul className='shrink-0'>
          <BarRow
            mine
            label={winnerLabel(MY_RANK)}
            value={String(MY_RANK.count)}
            ratio={MY_RANK.count / TOP_WINNER.count}
          />
        </ul>
      </TileFigure>
    </BoardTile>
  );
}
