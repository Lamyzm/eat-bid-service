/** @module 책임: 펼친 놓쳤지만 칸 맨 위의 큰 숫자와 그 공고들의 낙찰 금액을 나란히 그린다. */
import { formatEokWon, groupDigits } from '@/shared/lib/number-format';
import { TileNumber } from '@/shared/ui/expand-board/tile-face';
import { FlowText } from '@/shared/ui/flow-number';

import type { ReplayFigures } from '../utils/present-missed';

export function MissedTotal({ figures }: { readonly figures: ReplayFigures }) {
  return (
    <div data-slot='missed-total' className='flex shrink-0 items-end'>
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
