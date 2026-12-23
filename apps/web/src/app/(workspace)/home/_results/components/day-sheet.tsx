/** @module 책임: 고른 날의 자료 판 — 날짜, 결과 요약, 새 결과와 결과가 좋은 공고부터의 목록 — 를 그린다. */
'use client';

import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

import { ReadFailure } from '@/shared/ui/empty-state';
import { TileSheet } from '@/shared/ui/expand-board/tile-full';
import { FlowText } from '@/shared/ui/flow-number';

import { OpenedNoticeRow } from '@/app/(workspace)/home/_components/opened-notice-row';
import { dayTitle } from '@/app/(workspace)/home/_utils/kst-text';
import type { OpenedNotice } from '@/app/(workspace)/home/_utils/notices';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';
import { useDayNotices } from '../hooks/use-day-notices';
import { figuresSummary, type ResultFigures } from '../utils/month-results';
import type { NewResults } from '../utils/new-results';
import { NewMark } from './new-badge';
import { SheetRowsSkeleton } from './sheet-rows-skeleton';

export function DaySheet({
  home,
  day,
  figures,
  fresh
}: {
  readonly home: MyHomeV2Response;
  readonly day: string;
  readonly figures: ResultFigures;
  readonly fresh: NewResults | null;
}) {
  const state = useDayNotices(home, day);
  return (
    <TileSheet
      title={<FlowText roll='digits'>{dayTitle(day)}</FlowText>}
      resetKey={day}
      description={
        <p className='tabular-nums'>
          <FlowText>{figuresSummary(figures)}</FlowText>
        </p>
      }
    >
      <DayNotices state={state} fresh={fresh} />
    </TileSheet>
  );
}

function DayNotices({
  state,
  fresh
}: {
  readonly state: ReadState<readonly OpenedNotice[]>;
  readonly fresh: NewResults | null;
}) {
  switch (state.kind) {
    case 'pending':
      return <SheetRowsSkeleton />;
    case 'failed':
      return <ReadFailure subject='이날의 공고' onRetry={state.retry} />;
    case 'ready': {
      const isNew = ({ auctionId }: OpenedNotice) => fresh?.auctionIds.has(auctionId) ?? false;
      const news = state.value.filter(isNew);
      const seen = state.value.filter((notice) => !isNew(notice));
      return (
        <ul>
          {/* 새 결과를 위에 모은다. */}
          {[...news, ...seen].map((notice) => (
            <OpenedNoticeRow
              key={notice.auctionId}
              notice={notice}
              mark={isNew(notice) ? <NewMark /> : undefined}
            />
          ))}
        </ul>
      );
    }
  }
}
