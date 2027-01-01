/**
 * @module 책임: 접은 `최근 1년` 칸의 모습 — 기준 사업장의 내 낙찰과 eatbid 값이었다면의 낙찰, 어디서 셌는지, 달마다 쌍 막대 — 을 그린다. 달을 짚으면 두 숫자가 그달 것이
 * 된다.
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import { useState, type ReactNode } from 'react';

import { WinFacts } from '@/entities/value-method/components/win-facts';
import { GhostPairs, YearPairs } from '@/entities/value-method/components/year-pairs';
import { monthPairs } from '@/entities/value-method/utils/month-pairs';
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';
import { FlowText } from '@/shared/ui/flow-number';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { REPLAY_NAME } from '../utils/tile';
import { basisText, monthOf, NOTHING_COMPARED, type YearWins } from '../utils/year-wins';

export function ReplayFace({
  wins,
  onPick
}: {
  /** 등록한 사업장이 없으면 null이다. */
  readonly wins: YearWins | null;
  readonly onPick: (month: string) => void;
}) {
  if (wins === null) return <EmptyFace>{customerStateCopy('block.no-business').title}</EmptyFace>;
  if (wins.figures.compared === 0) return <EmptyFace>{NOTHING_COMPARED}</EmptyFace>;
  return <CountedFace wins={wins} onPick={onPick} />;
}

function CountedFace({
  wins,
  onPick
}: {
  readonly wins: YearWins;
  readonly onPick: (month: string) => void;
}) {
  const [pointed, setPointed] = useState<string | null>(null);
  const shown = monthOf(wins, pointed);
  const figures = shown?.figures ?? wins.figures;
  return (
    <div data-slot='year-face'>
      <div data-slot='year-head'>
        <WinFacts figures={figures} widest={wins.figures} replayName={REPLAY_NAME} />
        <TileCaption>
          <FlowText>{basisText(shown?.month ?? null, figures.compared)}</FlowText>
        </TileCaption>
      </div>
      <TileFigure>
        <YearPairs
          pairs={monthPairs(wins.months)}
          pointed={shown?.month ?? null}
          onPoint={setPointed}
          onPick={onPick}
        />
      </TileFigure>
    </div>
  );
}

function EmptyFace({ children }: { readonly children: ReactNode }) {
  const { reads } = useAuctionScope();
  return (
    <>
      <TileNumber size='name'>기록 없음</TileNumber>
      <TileCaption>{children}</TileCaption>
      <TileFigure>
        <GhostPairs month={reads.year.throughMonth} />
      </TileFigure>
    </>
  );
}
