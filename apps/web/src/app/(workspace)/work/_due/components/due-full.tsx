/** @module 책임: 펼친 `오늘 마감` — 왼쪽 날짜 단추와 그날의 마감 시각 막대, 오른쪽 같은 조건의 공고 목록 — 을 잇는다. 날이나 시각을 누르면 그때 마감하는 공고만 남고, 다시 누르면 풀린다. */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import type { CSSProperties, ReactNode } from 'react';

import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { TileFull, TileSide } from '@/shared/ui/expand-board/tile-full';
import { Toggle } from '@/shared/ui/toggle';

import { ReadFull, Refreshing } from '@/app/(workspace)/work/_components/read-face';
import { useNoticeSearch } from '@/app/(workspace)/work/_hooks/use-notice-search';
import { useNoticeSummary } from '@/app/(workspace)/work/_hooks/use-notice-summary';
import type { NoticeSummary } from '@/entities/open-notice/utils/notice-summary';
import { monthDay, weekdayName } from '@/app/(workspace)/work/_utils/day-text';
import { dueDays } from '../utils/present-days';
import { dueHours } from '../utils/present-hours';
import './due.css';

export default function DueFull({ list }: { readonly list: ReactNode }) {
  const state = useNoticeSummary();
  return (
    <ReadFull state={state}>
      {(summary, refreshing) => (
        <TileFull>
          <Refreshing active={refreshing}>
            <DuePicker summary={summary} />
          </Refreshing>
          {list}
        </TileFull>
      )}
    </ReadFull>
  );
}

/** 고른 날이 줄 밖에 있으면 그 날부터 보인다. */
function showPickedDay(row: HTMLDivElement | null) {
  const day = row?.querySelector('[aria-pressed="true"]');
  if (row && day)
    row.scrollLeft += day.getBoundingClientRect().left - row.getBoundingClientRect().left;
}

function DuePicker({
  summary: {
    facets: { closingDays, closingHours },
    filter: { today },
    open
  }
}: {
  readonly summary: NoticeSummary;
}) {
  const { search, change } = useNoticeSearch();
  const shownDay = closingHours.day;
  const date = monthDay(shownDay);
  const hours = dueHours(closingHours, search.day === shownDay ? search.hour : null);
  return (
    <TileSide>
      <div ref={showPickedDay} data-slot='due-days' role='group' aria-label='마감일 고르기'>
        {dueDays(closingDays, open.facets.closingDays, { today, picked: search.day }).map(
          ({ day, name, date, count }) => {
            const picked = search.day === day;
            return (
              <Toggle
                key={day}
                aria-label={`${name} ${date} ${formatCount(count)}`}
                data-shown={day === shownDay || undefined}
                pressed={picked}
                disabled={count === 0 && !picked}
                onPressedChange={() => change({ day: picked ? null : day, hour: null })}
                className='h-auto min-w-0 cursor-pointer flex-col gap-0 rounded-panel bg-tile-track p-0 text-tile-ink hover:bg-tile-mark hover:text-tile-ink aria-pressed:bg-tile-ink aria-pressed:text-tile-ground aria-pressed:hover:bg-tile-ink'
              >
                <span>{name}</span>
                <b>
                  {groupDigits(count)}
                  <small>건</small>
                </b>
                <span>{date}</span>
              </Toggle>
            );
          }
        )}
      </div>
      <h3 data-slot='due-hours-title'>
        {date} {weekdayName(shownDay)} 시각별 마감 건수
      </h3>
      {hours.length === 0 ? (
        <p data-slot='due-none'>
          {open.total === 0
            ? customerStateCopy('block.empty.work').title
            : customerStateCopy('block.empty.work-filtered', {}).title}
        </p>
      ) : (
        <div data-slot='due-hours' role='group' aria-label={`${date} 마감 시각 고르기`}>
          {hours.map(({ hour, count, ratio, picked }) => (
            <Toggle
              key={hour}
              aria-label={`${date} ${hour}시 ${formatCount(count)}`}
              pressed={picked}
              onPressedChange={() => change({ day: shownDay, hour: picked ? null : hour })}
              className='h-full w-full min-w-0 cursor-pointer rounded-control px-1.5 py-0 text-tile-ink hover:bg-tile-track hover:text-tile-ink aria-pressed:bg-panel aria-pressed:text-ink-1 aria-pressed:hover:bg-panel'
            >
              <span>{hour}시</span>
              <i aria-hidden style={{ '--ratio': ratio } as CSSProperties} />
              <b>{formatCount(count)}</b>
            </Toggle>
          ))}
        </div>
      )}
    </TileSide>
  );
}
