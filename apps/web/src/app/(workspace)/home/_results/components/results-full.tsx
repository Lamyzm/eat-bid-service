/** @module 책임: 펼친 이번 달 칸 — 왼쪽 달 옮기기와 달력, 오른쪽 고른 날의 공고 — 를 잇는다. 고른 달과 날은 펼쳐 있는 동안만 산다. */
'use client';

import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';
import { useState } from 'react';

import { ReadFailure } from '@/shared/ui/empty-state';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';

import { Refreshing } from '@/app/(workspace)/home/_components/refreshing';
import { useLateLanes } from '@/app/(workspace)/home/_hooks/use-late-lanes';
import { UNREAD_RESULTS_TEXT } from '@/app/(workspace)/home/_utils/intake-mark';
import { monthTitle } from '@/app/(workspace)/home/_utils/kst-text';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';
import { homeBuilt } from '@/app/(workspace)/home/_utils/refresh-mark';
import { useMonthDays } from '../hooks/use-month-days';
import { useSeenResults } from '../hooks/use-seen-results';
import { calendarMonth } from '../utils/calendar';
import { dayGrid } from '../utils/dots';
import { isMonthUnread, landingDay, type MonthDays } from '../utils/month-results';
import type { NewResults } from '../utils/new-results';
import { figuresOfDay, firstLanding, type Landing } from '../utils/result-days';
import { DaySheet } from './day-sheet';
import { MonthCalendar } from './month-calendar';
import { MonthStepper } from './month-stepper';
import { MonthSummary } from './month-summary';
import { SheetRowsSkeleton } from './sheet-rows-skeleton';

export default function ResultsFull({
  home,
  refreshing
}: {
  readonly home: MyHomeV2Response;
  readonly refreshing: boolean;
}) {
  const fresh = useSeenResults(home, refreshing);
  const [picked, setPicked] = useState(() => firstLanding(home, fresh));
  const { month } = picked;
  const late = useLateLanes(homeBuilt(home));
  const unread = month === home.month && isMonthUnread(home, late);
  const { state, prepare } = useMonthDays(home, month);
  const days = state.kind === 'ready' ? state.value : [];
  const day =
    picked.day !== null && figuresOfDay(days, picked.day) !== null ? picked.day : landingDay(days);
  return (
    <TileFull>
      <Refreshing active={refreshing}>
        <TileSide>
          <div className='flex shrink-0 items-center justify-between gap-3'>
            <MonthStepper
              month={month}
              thisMonth={home.month}
              onIntent={prepare}
              onMove={(next) => setPicked({ month: next, day: null })}
            />
            {state.kind === 'ready' && !unread ? <MonthSummary days={days} /> : null}
          </div>
          <MonthCalendar
            calendar={calendarMonth(month, days)}
            grid={dayGrid(days)}
            read={state.kind}
            picked={day}
            fresh={fresh}
            onPick={(next) => setPicked({ month, day: next })}
          />
        </TileSide>
        <ResultsSheet
          state={state}
          picked={{ month, day }}
          unread={unread}
          home={home}
          fresh={fresh}
        />
      </Refreshing>
    </TileFull>
  );
}

function ResultsSheet({
  state,
  picked: { month, day },
  unread,
  home,
  fresh
}: {
  readonly state: ReadState<MonthDays>;
  readonly picked: Landing;
  /** 수집이 늦어 이 달의 결과를 하나도 읽지 못했는가다. */
  readonly unread: boolean;
  readonly home: MyHomeV2Response;
  readonly fresh: NewResults | null;
}) {
  switch (state.kind) {
    case 'pending':
      return (
        <TileSheet title={monthTitle(month)}>
          <SheetRowsSkeleton />
        </TileSheet>
      );
    case 'failed':
      return (
        <TileSheet title={monthTitle(month)}>
          <ReadFailure subject='이 달의 결과' onRetry={state.retry} />
        </TileSheet>
      );
    case 'ready': {
      const figures = day === null ? null : figuresOfDay(state.value, day);
      if (day === null || figures === null)
        return (
          <TileSheet
            title={monthTitle(month)}
            description={unread ? UNREAD_RESULTS_TEXT : '이 달에는 넣은 공고가 없어요'}
          >
            {null}
          </TileSheet>
        );
      return <DaySheet home={home} day={day} figures={figures} fresh={fresh} />;
    }
  }
}
