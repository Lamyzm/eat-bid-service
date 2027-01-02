/** @module 책임: `이 학교 최다 낙찰`(모두 한 번씩이면 `이 학교 낙찰 업체`) 칸을 판에 놓는다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/auctions/[auctionId]/_components/read-face';
import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { useBidders } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-bidders';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import { itemText } from '@/app/(workspace)/auctions/[auctionId]/_utils/notice';
import { FIRMS_TILE, firmsTitleOf } from '../utils/tile';
import { FirmsFace } from './firms-face';
// 펼친 모습에만 쓴다. 펼친 내용의 파일에서 부르면 서버가 보낸 HTML에 실리지 않아, 펼친 채 새로고침할 때 화면이 한 번 밀린다.
import './firms-full.css';

const FirmsFull = lazyFull(() => import('./firms-full'));

export function FirmsTile() {
  const { notice } = useAuctionScope();
  const { businesses } = useStanding();
  const state = useBidders();
  return (
    <BoardTile
      {...FIRMS_TILE}
      title={state.kind === 'ready' ? firmsTitleOf(state.value.firms) : FIRMS_TILE.title}
      onIntent={FirmsFull.preload}
      full={<FirmsFull />}
    >
      <ReadFace state={state}>
        {(bidders) => (
          <FirmsFace item={itemText(notice.items)} bidders={bidders} businesses={businesses} />
        )}
      </ReadFace>
    </BoardTile>
  );
}
