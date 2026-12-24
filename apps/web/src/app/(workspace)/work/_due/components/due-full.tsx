/** @module 책임: 펼친 `오늘 마감` — 날짜마다의 막대와 그날의 시간마다의 막대 — 을 그린다. 막대를 누르면 그날(그 시각)에 마감하는 공고만 남고, 다시 누르면 풀린다. */
'use client';

import type { CSSProperties } from 'react';

import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { Toggle } from '@/shared/ui/toggle';

import { ReadFull, Refreshing } from '@/app/(workspace)/work/_components/read-face';
import { ShowNotices } from '@/app/(workspace)/work/_components/show-notices';
import { useNoticeSearch } from '@/app/(workspace)/work/_hooks/use-notice-search';
import { useNoticeSummary } from '@/app/(workspace)/work/_hooks/use-notice-summary';
import type { NoticeSummary } from '@/app/(workspace)/work/_utils/notice-summary';
import { dayName } from '@/app/(workspace)/work/_utils/day-text';
import { dueDays } from '../utils/present-days';
import { dueHours } from '../utils/present-hours';
import './due.css';

export default function DueFull() {
  const state = useNoticeSummary();
  return (
    <ReadFull state={state}>
      {(summary, refreshing) => (
        <div data-slot='due-full'>
          <div data-slot='due-head'>
            <p>날짜를 누르면 그날 마감되는 공고만 보여요</p>
            <ShowNotices />
          </div>
          <Refreshing active={refreshing}>
            <DueBars summary={summary} />
          </Refreshing>
        </div>
      )}
    </ReadFull>
  );
}

/** 좁은 창에서는 스물네 시간이 다 서지 못한다. 새벽의 빈 막대 대신 고른 시각이나 첫 마감 시각부터 보인다. */
function showFirstHour(box: HTMLDivElement | null) {
  const first =
    box?.querySelector<HTMLElement>('[aria-pressed="true"]') ??
    box?.querySelector<HTMLElement>('[data-slot="toggle"]:not(:disabled)');
  if (box && first)
    box.scrollLeft += first.getBoundingClientRect().left - box.getBoundingClientRect().left;
}

function DueBars({
  summary: {
    facets: { closingDays, closingHours },
    filter: { today },
    open
  }
}: {
  readonly summary: NoticeSummary;
}) {
  const { search, change } = useNoticeSearch();
  const hoursOf = dayName(closingHours.day, today);
  return (
    <>
      <div data-slot='due-days' role='group' aria-label='마감일 고르기'>
        {dueDays(closingDays, open.facets.closingDays, today).map(({ day, name, count, ratio }) => {
          const picked = search.day === day;
          return (
            <DueBar
              key={day}
              label={`${name} ${formatCount(count)}`}
              name={name}
              count={count}
              ratio={ratio}
              picked={picked}
              onPick={() => change({ day: picked ? null : day, hour: null })}
            />
          );
        })}
      </div>
      <h3>{hoursOf} 시간대별 마감</h3>
      <div
        key={closingHours.day}
        ref={showFirstHour}
        data-slot='due-hours'
        role='group'
        aria-label={`${hoursOf} 마감 시각 고르기`}
      >
        {dueHours(closingHours).map(({ hour, count, ratio }) => {
          const picked = search.day === closingHours.day && search.hour === hour;
          return (
            <DueBar
              key={hour}
              label={`${hoursOf} ${hour}시 ${formatCount(count)}`}
              name={`${hour}시`}
              count={count}
              ratio={ratio}
              picked={picked}
              onPick={() => change({ day: closingHours.day, hour: picked ? null : hour })}
            />
          );
        })}
      </div>
    </>
  );
}

function DueBar({
  label,
  name,
  count,
  ratio,
  picked,
  onPick
}: {
  readonly label: string;
  readonly name: string;
  readonly count: number;
  readonly ratio: number;
  readonly picked: boolean;
  readonly onPick: () => void;
}) {
  return (
    <Toggle
      aria-label={label}
      pressed={picked}
      disabled={count === 0 && !picked}
      onPressedChange={onPick}
      className='grid h-full cursor-pointer min-w-0 justify-stretch gap-0 rounded-control p-0 text-ink-1 hover:bg-press hover:text-ink-1 disabled:opacity-100 aria-pressed:bg-brand-weak aria-pressed:hover:bg-brand-weak-2'
    >
      <b>{count === 0 ? '' : groupDigits(count)}</b>
      <i aria-hidden style={{ '--ratio': ratio } as CSSProperties} />
      <span>{name}</span>
    </Toggle>
  );
}
