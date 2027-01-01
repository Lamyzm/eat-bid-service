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
import { useRounds } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-rounds';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import { useNowColumn } from '../hooks/use-now-column';
import { usePastView } from '../hooks/use-past-view';
import { PAST_TILE } from '../utils/tile';
import { PastFace } from './past-face';
// 펼친 모습에만 쓴다. 펼친 내용의 파일에서 부르면 서버가 보낸 HTML에 실리지 않아, 펼친 채 새로고침할 때 화면이 한 번 밀린다.
import './past-full.css';

const PastFull = lazyFull(() => import('./past-full'));

export function PastTile() {
  const { notice, asOf } = useAuctionScope();
  const rounds = useRounds();
  const read = useEatbidValues();
  const values = useOfferedValues(read);
  const { standing } = useStanding();
  const picks = usePastView(notice.items);
  const now = useNowColumn();
  return (
    <BoardTile {...PAST_TILE} onIntent={PastFull.preload} full={<PastFull picks={picks} />}>
      <ReadFace state={rounds}>
        {(found) => (
          <PastFace
            rounds={found}
            open={notice}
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
