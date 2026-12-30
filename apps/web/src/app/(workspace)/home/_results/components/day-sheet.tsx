/** @module 책임: 고른 날의 자료 판 — 날짜, 결과 요약, 새 결과와 결과가 좋은 공고부터의 목록 — 를 그린다. */
'use client';

import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';
import { Fragment } from 'react';

import { cn } from '@/shared/lib/cn';
import { ReadFailure } from '@/shared/ui/empty-state';
import { TileSheet } from '@/shared/ui/expand-board/tile-full';
import { FlowText } from '@/shared/ui/flow-number';

import { OpenedNoticeRow } from '@/app/(workspace)/home/_components/opened-notice-row';
import { dayTitle } from '@/app/(workspace)/home/_utils/kst-text';
import type { NoticeResult, OpenedNotice } from '@/app/(workspace)/home/_utils/notices';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';
import { useDayNotices } from '../hooks/use-day-notices';
import { figuresParts, type ResultFigures } from '../utils/month-results';
import type { NewResults } from '../utils/new-results';
import { RESULT_GROUND } from './day-mix';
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
      description={<DayResults figures={figures} />}
    >
      <DayNotices state={state} fresh={fresh} />
    </TileSheet>
  );
}

/** 달력의 점이 되는 결과와 그 색이다. 유찰처럼 세지 않는 결과는 점이 없어 표지도 없다. */
const DOT_GROUND: Readonly<Partial<Record<NoticeResult, string>>> = {
  won: RESULT_GROUND.won,
  'above-floor': RESULT_GROUND.above,
  'below-floor': RESULT_GROUND.below
};

/** `낙찰 1건, 하한 위 3건`. 결과마다 달력의 점과 같은 색의 표지를 앞에 두어 점의 뜻을 말한다. */
function DayResults({ figures }: { readonly figures: ResultFigures }) {
  const parts = figuresParts(figures);
  return (
    <p className='tabular-nums'>
      {parts.map(({ result, text }, index) => (
        <Fragment key={result}>
          {index === 0 ? null : ', '}
          <span className='whitespace-nowrap'>
            {DOT_GROUND[result] === undefined ? null : (
              <span
                aria-hidden
                className={cn('mr-1.5 inline-block size-2 rounded-full', DOT_GROUND[result])}
              />
            )}
            <FlowText>{text}</FlowText>
          </span>
        </Fragment>
      ))}
    </p>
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
