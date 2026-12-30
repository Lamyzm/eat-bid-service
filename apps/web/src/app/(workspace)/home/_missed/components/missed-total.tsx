/** @module 책임: 펼친 놓쳤지만 칸 맨 위의 큰 숫자와 그 공고들의 낙찰 금액을 나란히 그린다. */
import type { CSSProperties } from 'react';

import { formatEokWon, groupDigits } from '@/shared/lib/number-format';
import { TileNumber } from '@/shared/ui/expand-board/tile-face';
import { FlowText } from '@/shared/ui/flow-number';

import type { ReplayFigures } from '../utils/present-missed';

export function MissedTotal({
  figures,
  widest
}: {
  readonly figures: ReplayFigures;
  /** 1년의 숫자다. 달을 골라 자릿수가 줄어도 옆의 금액이 움직이지 않게 이만큼 자리를 둔다. */
  readonly widest: ReplayFigures;
}) {
  return (
    <div
      data-slot='missed-total'
      className='flex shrink-0 items-end'
      style={{ '--widest': `"${groupDigits(widest.replayWonMissed)}"` } as CSSProperties}
    >
      <TileNumber unit='건'>{groupDigits(figures.replayWonMissed)}</TileNumber>
      <p className='tabular-nums'>
        <span className='block'>낙찰 금액</span>
        <b className='block font-bold tracking-tight whitespace-nowrap'>
          <FlowText roll='digits' arrive>
            {formatEokWon(figures.replayAmountMissed.amount)}
          </FlowText>
        </b>
      </p>
    </div>
  );
}
