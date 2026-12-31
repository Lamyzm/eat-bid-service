/**
 * @module 책임: 접은 칸의 모습 — 최근 1년 내 낙찰과 eatbid 값의 낙찰, 어디서 셌는지, 두 수를 달마다 쌓은 곡선 — 을 그린다. 공고 표는 칸을 펼치면 나온다. 아직 견줄 것이 없으면
 * 언제 나오는지 한 문장을 크게 쓴다.
 */
'use client';

import { useState } from 'react';

import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';
import { FlowText } from '@/shared/ui/flow-number';

import { periodText, type MissedView, type ReplayWins } from '../utils/present-missed';
import { risePoints, untilText } from '../utils/rise';
import { GhostRise, RiseChart } from './rise-chart';
import { WinFacts } from './win-facts';

export function MissedFace({
  view,
  month,
  onPick
}: {
  readonly view: MissedView;
  /** 이번 달이다. */
  readonly month: string;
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
      return <CountedFace wins={view.wins} onPick={onPick} />;
  }
}

function CountedFace({
  wins,
  onPick
}: {
  readonly wins: ReplayWins;
  readonly onPick: (month: string) => void;
}) {
  const [pointed, setPointed] = useState<string | null>(null);
  const points = risePoints(wins.months);
  const until = points.find(({ month }) => month === pointed) ?? null;
  return (
    <>
      <WinFacts figures={until ?? wins.figures} widest={wins.figures} />
      <TileCaption>
        <FlowText>{until === null ? periodText(null, wins.figures) : untilText(until)}</FlowText>
      </TileCaption>
      <TileFigure>
        <RiseChart
          points={points}
          pointed={until?.month ?? null}
          onPoint={setPointed}
          onPick={onPick}
        />
      </TileFigure>
    </>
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
        <GhostRise month={month} />
      </TileFigure>
    </div>
  );
}
