/** @module 책임: `이 학교 최다 낙찰` 칸을 판에 놓는다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/auctions/[auctionId]/_components/read-face';
import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { useBidders } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-bidders';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import { itemText } from '@/app/(workspace)/auctions/[auctionId]/_utils/notice';
import { FIRMS_TILE } from '../utils/tile';
import { FirmsFace } from './firms-face';

const FirmsFull = lazyFull(() => import('./firms-full'));

export function FirmsTile() {
  const { notice } = useAuctionScope();
  const { businesses } = useStanding();
  return (
    <BoardTile {...FIRMS_TILE} onIntent={FirmsFull.preload} full={<FirmsFull />}>
      <ReadFace state={useBidders()}>
        {(bidders) => (
          <FirmsFace item={itemText(notice.items)} bidders={bidders} businesses={businesses} />
        )}
      </ReadFace>
    </BoardTile>
  );
}
