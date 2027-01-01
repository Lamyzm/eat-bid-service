/** @module 책임: 내 낙찰과 eatbid 값의 낙찰 건수를 막대와 같은 색 이름표를 달아 나란히 그린다. 홈과 공고 상세의 접은 칸과 펼친 칸이 같은 것을 쓴다. */
import type { ValueMethodFiguresWire } from '@eatbid/contracts/api/v1/me';

import { groupDigits } from '@/shared/lib/number-format';
import { EntryNumber } from '@/shared/ui/expand-board/entry-number';
import { LegendMark, TileFacts, type TileFact } from '@/shared/ui/expand-board/tile-face';
import { Skeleton } from '@/shared/ui/skeleton';

type Wins = Pick<ValueMethodFiguresWire, 'won' | 'replayWon'>;

const REPLAY_NAME = 'eatbid 값';

export function WinFacts({
  figures,
  widest,
  replayName = REPLAY_NAME
}: {
  readonly figures: Wins;
  /** 1년의 두 수다. 달을 짚어 자릿수가 줄어도 옆의 숫자가 움직이지 않게 이만큼 자리를 둔다. */
  readonly widest: Wins;
  /** 칸 제목이 `eatbid 값이었다면`을 말하지 않는 칸이 준다. */
  readonly replayName?: string;
}) {
  return (
    <NamedWins
      replayName={replayName}
      won={{ value: <Won count={figures.won} />, widest: `${groupDigits(widest.won)}건` }}
      replayWon={{
        value: <Won count={figures.replayWon} />,
        widest: `${groupDigits(widest.replayWon)}건`
      }}
    />
  );
}

/** 읽는 동안 두 숫자가 설 자리다. */
export function WinFactsSkeleton({ replayName = REPLAY_NAME }: { readonly replayName?: string }) {
  const waiting = { value: <CountSkeleton /> };
  return <NamedWins replayName={replayName} won={waiting} replayWon={waiting} />;
}

type Counted = Pick<TileFact, 'value' | 'widest'>;

function NamedWins({
  replayName,
  won,
  replayWon
}: {
  readonly replayName: string;
  readonly won: Counted;
  readonly replayWon: Counted;
}) {
  return (
    <TileFacts
      facts={[
        {
          key: 'mine',
          name: <LegendMark className='bg-tile-won'>내 낙찰</LegendMark>,
          ...won
        },
        {
          key: 'eatbid',
          name: <LegendMark className='bg-tile-mark'>{replayName}</LegendMark>,
          ...replayWon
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

function CountSkeleton() {
  return (
    <div className='flex h-lh items-center'>
      <Skeleton className='h-[0.8em] w-24 bg-tile-line' />
    </div>
  );
}
