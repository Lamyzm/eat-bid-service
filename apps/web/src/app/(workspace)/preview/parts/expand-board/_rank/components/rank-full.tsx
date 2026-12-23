/** @module 책임: `낙찰 1위 업체`의 펼친 모습 — 1위와 내 사업장, 순위 전체 막대 — 을 그린다. */
import { TileNumber } from '@/shared/ui/expand-board/tile-face';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';

import { BarRow } from '@/app/(workspace)/preview/parts/expand-board/_components/bar-row';
import { MY_RANK, OTHER_WINNERS, TOP_WINNER, winnerLabel } from '../utils/winners';

export default function RankFull() {
  return (
    <TileFull>
      <TileSide>
        <TileNumber size='name'>{TOP_WINNER.name}</TileNumber>
        <p className='text-control text-tile-sub'>
          2025년 12월부터 내가 넣은 공고에서 {TOP_WINNER.count}건
        </p>
      </TileSide>
      <TileSheet title='내가 넣은 공고, 2026년 11월까지 누적'>
        <ul data-tile-tone='amber' className='px-2.5'>
          {[TOP_WINNER, ...OTHER_WINNERS, MY_RANK].map((winner) => (
            <BarRow
              key={winner.name}
              mine={winner.mine}
              label={winnerLabel(winner)}
              value={`${winner.count}건`}
              ratio={winner.count / TOP_WINNER.count}
              className='h-11'
            />
          ))}
        </ul>
      </TileSheet>
    </TileFull>
  );
}
