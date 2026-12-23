/** @module 책임: 고른 날의 자료 판 — 날짜와 새 결과 수, 결과 요약, 범례, 결과가 좋은 공고부터의 목록 — 를 그린다. */
'use client';

import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

import { ReadFailure } from '@/shared/ui/empty-state';
import { TileSheet } from '@/shared/ui/expand-board/tile-full';

import { OpenedNoticeRow } from '@/app/(workspace)/home/_components/opened-notice-row';
import { ValueTrackLegend } from '@/app/(workspace)/home/_components/value-track';
import { dayTitle } from '@/app/(workspace)/home/_utils/kst-text';
import type { OpenedNotice } from '@/app/(workspace)/home/_utils/notices';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';
import { useDayNotices } from '../hooks/use-day-notices';
import { figuresSummary, type ResultFigures } from '../utils/month-results';
import { isNewNotice, type NewResults } from '../utils/new-results';
import { NewBadge } from './new-badge';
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
  const news =
    state.kind === 'ready' ? state.value.filter((notice) => isNewNotice(notice, fresh)).length : 0;
  return (
    <TileSheet
      title={
        <>
          {dayTitle(day)}
          {news === 0 ? null : <NewBadge count={news} />}
        </>
      }
      description={
        <>
          <p className='tabular-nums'>{figuresSummary(figures)}</p>
          <ValueTrackLegend />
        </>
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
      // 그날 공고가 모두 새 결과면 머리의 수만으로 충분하다. 줄마다 같은 표지를 되풀이하지 않는다.
      const mixed = state.value.some((notice) => !isNewNotice(notice, fresh));
      return (
        <ul>
          {state.value.map((notice) => (
            <OpenedNoticeRow
              key={notice.auctionId}
              notice={notice}
              mark={mixed && isNewNotice(notice, fresh) ? <NewBadge /> : undefined}
            />
          ))}
        </ul>
      );
    }
  }
}
