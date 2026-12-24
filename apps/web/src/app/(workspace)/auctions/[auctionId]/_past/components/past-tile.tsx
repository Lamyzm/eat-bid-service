/** @module 책임: `이 학교 지난 낙찰` 칸을 판에 놓는다. 방식별 값을 못 읽어도 지난 낙찰은 선다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/auctions/[auctionId]/_components/read-face';
import { useEatbidValues } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-eatbid-values';
import { useRounds } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-rounds';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import { NO_VALUES } from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import { PAST_TILE } from '../utils/tile';
import { PastFace } from './past-face';

const PastFull = lazyFull(() => import('./past-full'));

export function PastTile() {
  const rounds = useRounds();
  const values = useEatbidValues();
  const { standing } = useStanding();
  return (
    <BoardTile {...PAST_TILE} onIntent={PastFull.preload} full={<PastFull />}>
      <ReadFace state={rounds}>
        {(found) => (
          <PastFace
            rounds={found}
            standing={standing}
            values={values.kind === 'ready' ? values.value : NO_VALUES}
          />
        )}
      </ReadFace>
    </BoardTile>
  );
}
