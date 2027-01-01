/** @module 책임: 펼친 `최근 1년` 칸의 왼쪽 — 두 낙찰 수, 달마다 고르는 쌍 막대, 두 낙찰의 금액, 셈의 설명 — 을 그린다. */
import { useState } from 'react';

import { PairBars } from '@/entities/value-method/components/pair-bars';
import { WinFacts } from '@/entities/value-method/components/win-facts';
import { GhostPairs } from '@/entities/value-method/components/year-pairs';
import { monthPairs } from '@/entities/value-method/utils/month-pairs';
import { formatEokWon } from '@/shared/lib/number-format';
import { LegendMark, TileNumber } from '@/shared/ui/expand-board/tile-face';
import { TileSide } from '@/shared/ui/expand-board/tile-full';
import { FlowText } from '@/shared/ui/flow-number';

import { REPLAY_NAME } from '../utils/tile';
import {
  basisText,
  monthOf,
  NOTHING_COMPARED,
  type MonthWins,
  type YearWins
} from '../utils/year-wins';

export function YearSide({
  wins,
  month,
  onPick
}: {
  readonly wins: YearWins;
  readonly month: string | null;
  readonly onPick: (month: string | null) => void;
}) {
  const [pointed, setPointed] = useState<string | null>(null);
  const picked = monthOf(wins, month);
  const shown = monthOf(wins, pointed) ?? picked;
  const figures = shown?.figures ?? wins.figures;
  if (wins.figures.compared === 0) return <EmptySide months={wins.months} />;
  return (
    <TileSide
      description={<FlowText>{basisText(shown?.month ?? null, figures.compared)}</FlowText>}
    >
      <WinFacts figures={figures} widest={wins.figures} replayName={REPLAY_NAME} />
      <PairBars
        pairs={monthPairs(wins.months)}
        picked={picked?.month ?? null}
        pointed={pointed}
        onPoint={setPointed}
        // 마우스를 한 달에 둔 채 자판으로 다른 달을 고르면 고른 달을 보인다.
        onPick={(next) => {
          setPointed(null);
          onPick(next);
        }}
      />
      <dl data-slot='year-amounts'>
        <Amount name='내 낙찰 금액' mark='bg-tile-won' amount={figures.wonAmount.amount} />
        <Amount
          name='eatbid 값이었다면 낙찰 금액'
          mark='bg-tile-mark'
          amount={figures.replayAmount.amount}
        />
      </dl>
      {/* 사업장 이름을 넣지 않는다. 긴 이름을 고르면 글이 두 줄이 되어 위의 막대가 밀린다. */}
      <p className='mt-2.5 flex-none text-label text-tile-sub'>
        다른 업체가 넣은 값은 그대로 두고 내 값만 바꿔 등수를 다시 매겼어요.
      </p>
    </TileSide>
  );
}

function Amount({
  name,
  mark,
  amount
}: {
  readonly name: string;
  readonly mark: string;
  readonly amount: string;
}) {
  return (
    <div>
      <dt>
        <LegendMark className={mark}>{name}</LegendMark>
      </dt>
      <dd>
        <FlowText>{formatEokWon(amount)}</FlowText>
      </dd>
    </div>
  );
}

function EmptySide({ months }: { readonly months: readonly MonthWins[] }) {
  const last = months.at(-1)?.month;
  return (
    <TileSide description={NOTHING_COMPARED}>
      <TileNumber size='lead'>기록 없음</TileNumber>
      {last === undefined ? null : <GhostPairs month={last} />}
    </TileSide>
  );
}
