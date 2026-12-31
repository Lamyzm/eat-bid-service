/**
 * @module 책임: 접은 칸의 모습 — 왼쪽에 내 낙찰과 eatbid 값의 낙찰, 어디서 셌는지, 달마다 쌍 막대, 오른쪽 흰 판에 결과가 달라진 공고 — 을 그린다. 아직 견줄
 * 것이 없으면 판 없이 언제 나오는지 한 문장을 크게 쓴다.
 */
'use client';

import { useState, type ReactNode } from 'react';

import { monthPairs } from '@/entities/value-method/utils/month-pairs';
import { TileCaption, TileFigure, TileNumber, TileSplit } from '@/shared/ui/expand-board/tile-face';
import { FlowText } from '@/shared/ui/flow-number';

import { periodText, type MissedView, type ReplayWins } from '../utils/present-missed';
import { CompareTabs } from './compare-tabs';
import { WinFacts } from './win-facts';
import { GhostPairs, YearPairs } from './year-pairs';

export function MissedFace({
  view,
  month,
  list,
  onPick
}: {
  readonly view: MissedView;
  /** 이번 달이다. */
  readonly month: string;
  readonly list: ReactNode;
  readonly onPick: (month: string) => void;
}) {
  switch (view.kind) {
    case 'no-business':
      return (
        <EmptyMissed month={month}>
          사업장을 추가하면 최근 1년 결과를 비교해 볼 수 있어요
        </EmptyMissed>
      );
    case 'no-entries':
      return <EmptyMissed month={month}>넣은 공고가 개찰되면 비교해 볼 수 있어요</EmptyMissed>;
    case 'no-values':
      return <EmptyMissed month={month}>eatbid 값과 비교할 공고가 아직 없어요</EmptyMissed>;
    case 'counted':
      return <CountedFace wins={view.wins} list={list} onPick={onPick} />;
  }
}

function CountedFace({
  wins,
  list,
  onPick
}: {
  readonly wins: ReplayWins;
  readonly list: ReactNode;
  readonly onPick: (month: string) => void;
}) {
  const [pointed, setPointed] = useState<string | null>(null);
  const month = wins.months.find((entry) => entry.month === pointed) ?? null;
  const figures = month?.figures ?? wins.figures;
  return (
    <TileSplit
      sheet={
        <>
          <CompareTabs wins={wins} />
          {list}
        </>
      }
    >
      <WinFacts figures={figures} widest={wins.figures} />
      <TileCaption>
        <FlowText>{periodText(month?.month ?? null, figures)}</FlowText>
      </TileCaption>
      <TileFigure>
        <YearPairs
          pairs={monthPairs(wins.months)}
          pointed={month?.month ?? null}
          onPoint={setPointed}
          onPick={onPick}
        />
      </TileFigure>
    </TileSplit>
  );
}

function EmptyMissed({ month, children }: { readonly month: string; readonly children: string }) {
  return (
    <div data-slot='missed-empty'>
      <TileNumber asideOnly>
        <span aria-hidden>–</span>
        <span className='sr-only'>아직 없음</span>
      </TileNumber>
      <p data-slot='missed-empty-text'>{children}</p>
      <TileFigure>
        <GhostPairs month={month} />
      </TileFigure>
    </div>
  );
}
