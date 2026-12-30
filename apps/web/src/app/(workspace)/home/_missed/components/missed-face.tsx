/** @module 책임: 놓쳤지만 칸의 기본 모습 — 건수, 어디서 셌는지와 금액, 달마다 막대 — 을 그린다. */
import { formatCount, formatEokWon, groupDigits } from '@/shared/lib/number-format';
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';
import { FlowText } from '@/shared/ui/flow-number';

import { EmptyFace } from '@/app/(workspace)/home/_components/empty-face';
import { missedMonthBars, type MissedView } from '../utils/present-missed';
import { GhostBars, MonthBars } from './month-bars';

export function MissedFace({
  view,
  onPick
}: {
  readonly view: MissedView;
  readonly onPick: (month: string) => void;
}) {
  switch (view.kind) {
    case 'no-business':
      return <EmptyMissed>사업장을 추가하면 나와요</EmptyMissed>;
    case 'no-entries':
      return <EmptyMissed>넣은 공고가 개찰되면 비교해 볼 수 있어요</EmptyMissed>;
    case 'no-values':
      return <EmptyMissed>eatbid 값과 비교할 공고가 아직 없어요</EmptyMissed>;
    case 'counted': {
      const { figures } = view.wins;
      return (
        <>
          <TileNumber unit='건'>{groupDigits(figures.replayWonMissed)}</TileNumber>
          <TileCaption>
            <span data-slot='missed-period'>최근 1년 </span>
            낙찰받지 못한{' '}
            <span className='whitespace-nowrap'>
              <span data-slot='missed-notice-word'>공고 </span>
              <FlowText>{`${formatCount(figures.missed)} 중`}</FlowText>
            </span>
            <span data-slot='missed-amount'>
              <FlowText>{`낙찰 금액 ${formatEokWon(figures.replayAmountMissed.amount)}`}</FlowText>
            </span>
          </TileCaption>
          <TileFigure>
            <MonthBars bars={missedMonthBars(view.wins)} onPick={onPick} />
          </TileFigure>
        </>
      );
    }
  }
}

function EmptyMissed({ children }: { readonly children: string }) {
  return (
    <>
      <EmptyFace>{children}</EmptyFace>
      <TileFigure>
        <GhostBars />
      </TileFigure>
    </>
  );
}
