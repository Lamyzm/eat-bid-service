/** @module 책임: 이번 달 칸의 기본 모습 — 낙찰 건수, 개찰 건수와 새 결과, 공고마다 한 칸인 네모 그림 — 을 그린다. */
'use client';

import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

import { formatCount, groupDigits } from '@/shared/lib/number-format';
import {
  LegendMark,
  TileCaption,
  TileFigure,
  TileLegend,
  TileNumber
} from '@/shared/ui/expand-board/tile-face';

import { EmptyFace } from '@/app/(workspace)/home/_components/empty-face';
import { usePickedBusinesses } from '@/app/(workspace)/home/_hooks/use-picked-businesses';
import { openedCount, resultsView, type ResultFigures } from '../utils/month-results';
import { newResultsOf } from '../utils/new-results';
import { waffleMarks } from '../utils/waffle';
import { NewBadge } from './new-badge';
import { GhostWaffle, Waffle } from './waffle';

export function ResultsFace({ home }: { readonly home: MyHomeV2Response }) {
  const { picked } = usePickedBusinesses();
  const view = resultsView(home);
  switch (view.kind) {
    case 'no-business':
      return <EmptyResults>사업장을 추가하면 나와요</EmptyResults>;
    case 'no-entries':
      return <EmptyResults>넣은 공고가 개찰되면 나와요</EmptyResults>;
    case 'month':
      return (
        <MonthFace figures={view.figures} newCount={newResultsOf(home, picked)?.count ?? null} />
      );
  }
}

function EmptyResults({ children }: { readonly children: string }) {
  return (
    <>
      <EmptyFace>{children}</EmptyFace>
      <TileFigure>
        <GhostWaffle />
      </TileFigure>
    </>
  );
}

function MonthFace({
  figures,
  newCount
}: {
  readonly figures: ResultFigures;
  readonly newCount: number | null;
}) {
  const opened = openedCount(figures);
  return (
    <>
      <TileNumber unit='건'>{groupDigits(figures.won)}</TileNumber>
      <TileCaption>
        {opened === 0 ? '이번 달은 아직 개찰한 공고가 없어요' : `개찰 ${formatCount(opened)} 중`}
        {newCount === null ? null : <NewBadge count={newCount} />}
      </TileCaption>
      <TileFigure>
        {opened === 0 ? (
          <GhostWaffle />
        ) : (
          <>
            <Waffle marks={waffleMarks(figures)} />
            <TileLegend>
              <LegendMark className='bg-tile-mark'>
                하한 위 {groupDigits(figures.aboveFloor)}
              </LegendMark>
              <LegendMark className='bg-tile-track'>
                하한미달 {groupDigits(figures.belowFloor)}
              </LegendMark>
            </TileLegend>
          </>
        )}
      </TileFigure>
    </>
  );
}
