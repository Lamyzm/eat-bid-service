/** @module 책임: 내 낙찰과 eatbid 값의 낙찰 건수를 막대와 같은 색 이름표를 달아 나란히 그린다. 접은 칸과 펼친 칸이 같은 것을 쓴다. */
import { groupDigits } from '@/shared/lib/number-format';
import { EntryNumber } from '@/shared/ui/expand-board/entry-number';
import { LegendMark, TileFacts } from '@/shared/ui/expand-board/tile-face';

import type { ReplayFigures } from '../utils/present-missed';

type Wins = Pick<ReplayFigures, 'won' | 'replayWon'>;

export function WinFacts({
  figures,
  widest
}: {
  readonly figures: Wins;
  /** 1년의 두 수다. 달을 짚어 자릿수가 줄어도 옆의 숫자가 움직이지 않게 이만큼 자리를 둔다. */
  readonly widest: Wins;
}) {
  return (
    <TileFacts
      facts={[
        {
          key: 'mine',
          name: <LegendMark className='bg-tile-won'>내 낙찰</LegendMark>,
          value: <Won count={figures.won} />,
          widest: `${groupDigits(widest.won)}건`
        },
        {
          key: 'eatbid',
          name: <LegendMark className='bg-tile-mark'>eatbid 값</LegendMark>,
          value: <Won count={figures.replayWon} />,
          widest: `${groupDigits(widest.replayWon)}건`
        }
      ]}
    />
  );
}

function Won({ count }: { readonly count: number }) {
  return (
    <>
      <EntryNumber followed>{groupDigits(count)}</EntryNumber>
      <small>건</small>
    </>
  );
}
