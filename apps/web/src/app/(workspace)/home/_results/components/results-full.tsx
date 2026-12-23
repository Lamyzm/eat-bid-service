/** @module 책임: 펼친 이번 달 칸 — 왼쪽 달 옮기기와 달력, 오른쪽 고른 날의 공고 — 를 잇는다. 고른 달과 날은 펼쳐 있는 동안만 산다. */
'use client';

import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';
import { useState } from 'react';

import { ReadFailure } from '@/shared/ui/empty-state';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';

import { monthTitle } from '@/app/(workspace)/home/_utils/kst-text';
import { useMonthDays } from '../hooks/use-month-days';
import { useSeenResults } from '../hooks/use-seen-results';
import { calendarMonth } from '../utils/calendar';
import { landingDay } from '../utils/month-results';
import { figuresOfDay, firstDay } from '../utils/result-days';
import { DaySheet } from './day-sheet';
import { MonthCalendar } from './month-calendar';
import { MonthStepper } from './month-stepper';
import { SheetRowsSkeleton } from './sheet-rows-skeleton';

export default function ResultsFull({ home }: { readonly home: MyHomeV2Response }) {
  const fresh = useSeenResults(home);
  const [month, setMonth] = useState(home.month);
  const [picked, setPicked] = useState(() => firstDay(home, fresh));
  const { state, prepare } = useMonthDays(home, month);
  const days = state.kind === 'ready' ? state.value : [];
  const day = picked !== null && figuresOfDay(days, picked) !== null ? picked : landingDay(days);
  const figures = day === null ? null : figuresOfDay(days, day);
  return (
    <TileFull>
      <TileSide>
        <MonthStepper
          month={month}
          thisMonth={home.month}
          onIntent={prepare}
          onMove={(next) => {
            setMonth(next);
            setPicked(null);
          }}
        />
        <MonthCalendar
          calendar={calendarMonth(month, days)}
          loading={state.kind === 'pending'}
          picked={day}
          onPick={setPicked}
        />
      </TileSide>
      {state.kind === 'pending' ? (
        <TileSheet title={monthTitle(month)}>
          <SheetRowsSkeleton />
        </TileSheet>
      ) : state.kind === 'failed' ? (
        <TileSheet title={monthTitle(month)}>
          <ReadFailure subject='이 달의 결과' onRetry={state.retry} />
        </TileSheet>
      ) : day === null || figures === null ? (
        <TileSheet title={monthTitle(month)} description='이 달에는 넣은 공고가 없어요'>
          {null}
        </TileSheet>
      ) : (
        <DaySheet key={day} home={home} day={day} figures={figures} fresh={fresh} />
      )}
    </TileFull>
  );
}
