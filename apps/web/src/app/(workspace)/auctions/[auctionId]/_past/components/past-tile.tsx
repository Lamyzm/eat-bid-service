/**
 * @module 책임: `이 학교 지난 낙찰` 칸을 판에 놓는다. 고른 공고와 켠 줄을 여기서 들고 있어, 접었다 다시 펼쳐도 그대로다. 방식별 값을 못 읽어도 지난 낙찰은 선다.
 */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/auctions/[auctionId]/_components/read-face';
import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { useEatbidValues } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-eatbid-values';
import { useOfferedValues } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-offered-values';
import { useOutcome } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-outcome';
import { useRounds } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-rounds';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import { stageOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/stage';
import { useNowColumn } from '../hooks/use-now-column';
import { usePastView } from '../hooks/use-past-view';
import { PAST_TILE } from '../utils/tile';
import { PastFace } from './past-face';

const PastFull = lazyFull(() => import('./past-full'));

export function PastTile() {
  const { notice, asOf } = useAuctionScope();
  const rounds = useRounds();
  const outcome = useOutcome();
  const read = useEatbidValues();
  const values = useOfferedValues(read);
  const { standing } = useStanding();
  const picks = usePastView(notice.items);
  const now = useNowColumn();
  const open = {
    auctionId: notice.auctionId,
    openedAt: notice.openedAt,
    failed: outcome.kind === 'ready' && stageOf(outcome.value) === 'failed'
  };
  return (
    <BoardTile {...PAST_TILE} onIntent={PastFull.preload} full={<PastFull picks={picks} />}>
      <ReadFace state={rounds}>
        {(found) => (
          <PastFace
            rounds={found}
            open={open}
            asOf={asOf}
            standing={standing}
            values={values}
            isReading={read.kind === 'pending'}
            now={now}
            shown={picks.view.shown}
            onShow={picks.showLine}
          />
        )}
      </ReadFace>
    </BoardTile>
  );
}
