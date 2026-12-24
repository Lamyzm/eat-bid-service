/** @module 책임: 지역 낙찰률 칸을 판에 놓는다. 명단이 나온 공고만 이 공고의 낙찰값을 막대에 표시한다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';

import { ReadFace } from '@/app/(workspace)/auctions/[auctionId]/_components/read-face';
import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { useOutcome } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-outcome';
import { rateOf, type Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { useMarket } from '../hooks/use-market';
import { REGION_TILE, regionTitle } from '../utils/tile';
import { RegionFace } from './region-face';

export function RegionTile() {
  const { notice } = useAuctionScope();
  const market = useMarket();
  const won = useWinningRate();
  return (
    <BoardTile {...REGION_TILE} title={regionTitle(notice)}>
      <ReadFace state={market}>
        {(shape) => (
          <RegionFace market={shape} floorRate={Number(notice.floorRate ?? 90)} won={won} />
        )}
      </ReadFace>
    </BoardTile>
  );
}

function useWinningRate(): Rate | null {
  const outcome = useOutcome();
  if (outcome.kind !== 'ready' || outcome.value.state !== 'opened') return null;
  const { outcome: result } = outcome.value;
  return result.state === 'awarded' && result.winning !== null
    ? rateOf(result.winning.rate.value)
    : null;
}
