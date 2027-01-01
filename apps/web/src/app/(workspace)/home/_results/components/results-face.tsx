/** @module 책임: 이번 달 칸의 기본 모습 — 낙찰 건수, 개찰 건수와 새 결과, 공고마다 한 칸인 네모 그림 — 을 그린다. */
'use client';

import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

import { groupDigits } from '@/shared/lib/number-format';
import {
  LegendMark,
  TileCaption,
  TileFigure,
  TileLegend,
  TileNumber
} from '@/shared/ui/expand-board/tile-face';
import { FlowText } from '@/shared/ui/flow-number';

import { EmptyFace } from '@/app/(workspace)/home/_components/empty-face';
import { ReadCount } from '@/app/(workspace)/home/_components/read-count';
import type { IntakeLane } from '@/app/(workspace)/home/_utils/intake-mark';
import { useFilledPlaces } from '../hooks/use-filled-places';
import { useNewResults } from '../hooks/use-seen-results';
import {
  isMonthUnread,
  monthCaption,
  openedCount,
  resultsView,
  type ResultFigures
} from '../utils/month-results';
import type { NewCount } from '../utils/new-results';
import { waffleMarks } from '../utils/waffle';
import { NewBadge } from './new-badge';
import { GhostWaffle, Waffle } from './waffle';

export function ResultsFace({
  home,
  unreadLanes
}: {
  readonly home: MyHomeV2Response;
  readonly unreadLanes: readonly IntakeLane[];
}) {
  const fresh = useNewResults(home);
  const view = resultsView(home);
  switch (view.kind) {
    case 'no-business':
      return <EmptyResults>사업장을 추가하면 나와요</EmptyResults>;
    case 'no-entries':
      return <EmptyResults>넣은 공고가 개찰되면 나와요</EmptyResults>;
    case 'month':
      return (
        <MonthFace
          figures={view.figures}
          unread={isMonthUnread(home, unreadLanes)}
          scope={home.businesses.map(({ businessId }) => businessId).join()}
          news={fresh}
        />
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
  unread,
  scope,
  news
}: {
  readonly figures: ResultFigures;
  /** 이번 달 결과를 하나도 읽지 못했는가다. */
  readonly unread: boolean;
  /** 숫자가 어느 사업장의 것인가다. */
  readonly scope: string;
  readonly news: NewCount | null;
}) {
  const filling = useFilledPlaces(figures, scope);
  return (
    <>
      <div data-slot='results-head'>
        <TileNumber unit={unread ? undefined : '건'}>
          <ReadCount followed>{unread ? null : groupDigits(figures.won)}</ReadCount>
        </TileNumber>
        <TileCaption>
          {/* 옆에 지난달의 새 결과가 함께 설 수 있어 어느 달의 결과가 없는지 밝힌다. */}
          <FlowText>
            {unread ? '이번 달 결과는 아직 안 들어왔어요' : monthCaption(figures)}
          </FlowText>
          {news === null ? null : <NewBadge news={news} />}
        </TileCaption>
      </div>
      <TileFigure>
        {openedCount(figures) === 0 ? (
          <GhostWaffle />
        ) : (
          <>
            <Waffle
              marks={waffleMarks(figures)}
              filling={filling.places}
              onFilled={filling.clear}
            />
            <MonthLegend figures={figures} />
          </>
        )}
      </TileFigure>
    </>
  );
}

function MonthLegend({ figures }: { readonly figures: ResultFigures }) {
  return (
    <TileLegend>
      <LegendMark className='bg-tile-won'>
        <FlowText>{`낙찰 ${groupDigits(figures.won)}`}</FlowText>
      </LegendMark>
      <LegendMark className='bg-tile-mark'>
        <FlowText>{`하한 위 ${groupDigits(figures.aboveFloor)}`}</FlowText>
      </LegendMark>
      <LegendMark className='bg-tile-track'>
        <FlowText>{`하한미달 ${groupDigits(figures.belowFloor)}`}</FlowText>
      </LegendMark>
    </TileLegend>
  );
}
