/** @module 책임: 지역 낙찰률 칸을 판에 놓는다. 고른 사업장의 값과, 명단이 나온 공고의 낙찰값을 그림에 건넨다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/auctions/[auctionId]/_components/read-face';
import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { useMarket } from '../hooks/use-market';
import { useOwnMark } from '../hooks/use-own-mark';
import { useWinningRate } from '../hooks/use-reference';
import { REGION_TILE, regionTitle } from '../utils/tile';
import { RegionFace } from './region-face';
// 펼친 모습에만 쓴다. 펼친 내용의 파일에서 부르면 서버가 보낸 HTML에 실리지 않아, 펼친 채 새로고침할 때 화면이 한 번 밀린다.
import './region-full.css';

const RegionFull = lazyFull(() => import('./region-full'));

export function RegionTile() {
  const { notice, reads } = useAuctionScope();
  const market = useMarket();
  const own = useOwnMark();
  const won = useWinningRate();
  return (
    <BoardTile
      {...REGION_TILE}
      title={regionTitle(notice)}
      wideSheet
      onIntent={RegionFull.preload}
      full={reads.market === null ? null : <RegionFull />}
    >
      <ReadFace state={market}>
        {(shape) => (
          <RegionFace
            market={shape}
            floorRate={Number(notice.floorRate ?? 90)}
            own={own}
            won={won}
          />
        )}
      </ReadFace>
    </BoardTile>
  );
}
