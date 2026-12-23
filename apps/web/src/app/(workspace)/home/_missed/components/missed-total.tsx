/** @module 책임: 펼친 놓쳤지만 칸 맨 위의 큰 숫자와 두 줄 설명(몇 건 가운데인지, 낙찰 금액)을 나란히 그린다. */
import { formatCount, formatEokWon, groupDigits } from '@/shared/lib/number-format';
import { TileNumber } from '@/shared/ui/expand-board/tile-face';
import { FlowText } from '@/shared/ui/flow-number';

import type { ReplayFigures } from '../utils/present-methods';

export function MissedTotal({ figures }: { readonly figures: ReplayFigures }) {
  return (
    <div
      data-slot='missed-total'
      className='flex shrink-0 items-end gap-3.5 @max-[19rem]/tile-side:gap-2'
    >
      <TileNumber unit='건'>{groupDigits(figures.replayWonMissed)}</TileNumber>
      <p className='pb-1 text-label @max-[19rem]/tile-side:text-table @max-[19rem]/tile-side:tracking-tight'>
        <span className='block'>
          <FlowText roll='digits'>{`낙찰받지 못한 공고 ${formatCount(figures.missed)} 중`}</FlowText>
        </span>
        낙찰 금액{' '}
        <b className='text-subhead font-bold whitespace-nowrap tabular-nums @max-[19rem]/tile-side:text-label'>
          <FlowText roll='digits' arrive>
            {formatEokWon(figures.replayAmountMissed.amount)}
          </FlowText>
        </b>
      </p>
    </div>
  );
}
