/** @module 책임: 이번 달 칸의 기본 모습 — 낙찰 건수, 개찰 건수와 새 결과, 날짜마다의 낙찰 막대 — 을 그린다. */
'use client';

import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

import { groupDigits } from '@/shared/lib/number-format';
import {
  TileBeside,
  TileCaption,
  TileCorner,
  TileFigure,
  TileNumber
} from '@/shared/ui/expand-board/tile-face';
import { FlowText } from '@/shared/ui/flow-number';

import { EmptyFace } from '@/app/(workspace)/home/_components/empty-face';
import { ReadCount } from '@/app/(workspace)/home/_components/read-count';
import type { IntakeLane } from '@/app/(workspace)/home/_utils/intake-mark';
import { useNewResults } from '../hooks/use-seen-results';
import { dayBars } from '../utils/day-bars';
import { isMonthUnread, monthCaption, resultsView, type ResultsView } from '../utils/month-results';
import type { NewCount } from '../utils/new-results';
import { DayBars, GhostDays } from './day-bars';
import { NewBadge } from './new-badge';

export function ResultsFace({
  home,
  unreadLanes,
  onPick
}: {
  readonly home: MyHomeV2Response;
  readonly unreadLanes: readonly IntakeLane[];
  /** 막대를 누른 날이다. */
  readonly onPick: (day: string) => void;
}) {
  const fresh = useNewResults(home);
  const view = resultsView(home);
  switch (view.kind) {
    case 'no-business':
      return <EmptyResults month={home.month}>사업장을 추가하면 나와요</EmptyResults>;
    case 'no-entries':
      return <EmptyResults month={home.month}>넣은 공고가 개찰되면 나와요</EmptyResults>;
    case 'month':
      return (
        <MonthFace
          view={view}
          month={home.month}
          unread={isMonthUnread(home, unreadLanes)}
          news={fresh}
          onPick={onPick}
        />
      );
  }
}

function EmptyResults({ month, children }: { readonly month: string; readonly children: string }) {
  return (
    <TileBeside
      figure={
        <TileFigure>
          <GhostDays month={month} />
        </TileFigure>
      }
    >
      <EmptyFace>{children}</EmptyFace>
    </TileBeside>
  );
}

function MonthFace({
  view: { figures, days },
  month,
  unread,
  news,
  onPick
}: {
  readonly view: Extract<ResultsView, { kind: 'month' }>;
  /** 이번 달이다. */
  readonly month: string;
  /** 이번 달 결과를 하나도 읽지 못했는가다. */
  readonly unread: boolean;
  readonly news: NewCount | null;
  readonly onPick: (day: string) => void;
}) {
  const bars = dayBars(days);
  return (
    <TileBeside
      figure={
        <TileFigure>
          {unread || bars.length === 0 ? (
            <GhostDays month={month} />
          ) : (
            <DayBars bars={bars} onPick={onPick} />
          )}
        </TileFigure>
      }
    >
      <TileNumber unit={unread ? undefined : '건'}>
        <ReadCount followed>{unread ? null : groupDigits(figures.won)}</ReadCount>
      </TileNumber>
      <TileCaption>
        {/* 옆에 지난달의 새 결과가 함께 설 수 있어 어느 달의 결과가 없는지 밝힌다. */}
        <FlowText>{unread ? '이번 달 결과는 아직 안 들어왔어요' : monthCaption(figures)}</FlowText>
      </TileCaption>
      {news === null ? null : (
        <TileCorner>
          <NewBadge news={news} />
        </TileCorner>
      )}
    </TileBeside>
  );
}
