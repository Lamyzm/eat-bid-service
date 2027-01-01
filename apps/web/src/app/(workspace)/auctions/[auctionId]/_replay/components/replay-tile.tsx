/** @module 책임: `eatbid 값이었다면 낙찰` 칸을 판에 놓는다. 회차와 방식별 값을 함께 읽어야 센다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/auctions/[auctionId]/_components/read-face';
import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { useEatbidValues } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-eatbid-values';
import { useRounds } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-rounds';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import { itemNameOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/notice';
import { joinReads } from '@/app/(workspace)/auctions/[auctionId]/_utils/read-state';
import { yearBasis } from '@/app/(workspace)/auctions/[auctionId]/_utils/rounds-window';
import { REPLAY_TILE } from '../utils/tile';
import { ReplayFace } from './replay-face';

const ReplayFull = lazyFull(() => import('./replay-full'));

export function ReplayTile() {
  const { notice, asOf } = useAuctionScope();
  const { standing, registered } = useStanding();
  const state = joinReads(registered, joinReads(useRounds(), useEatbidValues()));
  return (
    <BoardTile {...REPLAY_TILE} onIntent={ReplayFull.preload} full={<ReplayFull />}>
      <ReadFace state={state}>
        {([some, [rounds, values]]) => (
          <ReplayFace
            item={itemNameOf(notice.items)}
            rounds={rounds}
            values={values}
            standing={standing}
            registered={some}
            yearBasis={yearBasis(rounds, notice.openedAt, asOf)}
          />
        )}
      </ReadFace>
    </BoardTile>
  );
}
