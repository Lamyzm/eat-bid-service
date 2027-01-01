/**
 * @module 책임: 마감 날과 시각으로 묶은 공고 목록과 이어 읽기를 그린다. 방향키로 줄을 옮기면 초점과 고른 공고가 함께 가고, Enter를 누르면 고른 공고의 카드로 간다.
 */
'use client';

import { useCallback, useEffect, useMemo, useRef, type KeyboardEvent } from 'react';

import { instantMilliseconds } from '@/shared/lib/instant-clock';
import { leftMinutesText } from '@/shared/lib/left-text';
import { formatCount } from '@/shared/lib/number-format';
import { useServerNow } from '@/shared/lib/use-server-now';
import { LoadingButton } from '@/shared/ui/loading-button';

import type { NoticeList } from '@/app/(workspace)/work/_hooks/use-notice-list';
import type { NoticeBusiness } from '@/app/(workspace)/work/_utils/businesses';
import type { OwnOf } from '../hooks/use-notice-own';
import { groupNotices } from '../utils/group-notices';
import { markShape } from '../utils/notice-marks';
import { NoticeRow } from './notice-row';

export function NoticeGroups({
  list,
  ownOf,
  businesses,
  countOn,
  selectedId,
  onSelect
}: {
  readonly list: NoticeList;
  readonly ownOf: OwnOf;
  readonly businesses: readonly NoticeBusiness[];
  /** 그날 마감하는 공고 수다. 모르면 null이다. */
  readonly countOn: (day: string) => number | null;
  /** 카드에 세울 공고를 아직 정하지 못했으면 null이다. */
  readonly selectedId: string | null;
  readonly onSelect: (id: string, opened: boolean, keyboard: boolean) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const { notices, today, asOf, more } = list;
  // 고른 줄이 없는 동안에도 자판으로 목록에 들어올 수 있다.
  const stopId = selectedId ?? notices[0]?.auctionAttemptId;
  const groups = useMemo(() => groupNotices(notices, today, countOn), [notices, today, countOn]);
  const shape = markShape(businesses.length);
  const move = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
      if (step === 0) return;
      const id = event.currentTarget.dataset.notice;
      const from = notices.findIndex(({ auctionAttemptId }) => auctionAttemptId === id);
      const next = notices[from + step]?.auctionAttemptId;
      if (from === -1 || next === undefined) return;
      event.preventDefault();
      onSelect(next, false, true);
      root.current?.querySelector<HTMLElement>(`[data-notice='${next}']`)?.focus();
    },
    [notices, onSelect]
  );
  return (
    <>
      <div ref={root} data-slot='notice-groups' data-marks={shape}>
        {groups.map(({ key, title, count, times }) => (
          <section key={key} aria-label={title}>
            <div data-slot='notice-day'>
              <h4>
                {title}
                {count === null ? null : <small>{formatCount(count)}</small>}
              </h4>
              {shape === 'columns' ? (
                // 줄마다 읽기 도구에 사업장 이름을 함께 적는다.
                <p aria-hidden data-slot='mark-columns'>
                  {businesses.map(({ businessId, shortName }) => (
                    <span key={businessId}>{shortName}</span>
                  ))}
                </p>
              ) : null}
            </div>
            {times.map(({ key: timeKey, time, closesAt, lines }) => (
              <div key={timeKey} data-slot='time-group'>
                <h5>
                  <b>{time}</b>
                  {closesAt === null ? null : <LeftNote closesAt={closesAt} asOf={asOf} />}
                </h5>
                <ul>
                  {lines.map((line) => (
                    <NoticeRow
                      key={line.id}
                      line={line}
                      own={ownOf(line.id)}
                      shape={shape}
                      selected={line.id === selectedId}
                      stop={line.id === stopId}
                      onSelect={onSelect}
                      onMove={move}
                    />
                  ))}
                </ul>
              </div>
            ))}
          </section>
        ))}
      </div>
      {more === null ? null : <More key={notices.length} more={more} />}
    </>
  );
}

/** 분마다 이 글만 다시 그린다. */
function LeftNote({ closesAt, asOf }: { readonly closesAt: string; readonly asOf: string }) {
  const left = instantMilliseconds(closesAt) - useServerNow(asOf, 'minute');
  return <span>{left <= 0 ? '마감 지남' : `${leftMinutesText(left)} 뒤`}</span>;
}

/** 끝이 가까워지면 다음 쪽을 부른다. 다른 것을 읽는 사이 끝에 닿았으면 그 읽기가 끝난 뒤 부른다. 못 읽었으면 저절로 되풀이하지 않고 단추로 다시 시도한다. */
function More({ more }: { readonly more: NonNullable<NoticeList['more']> }) {
  const mark = useRef<HTMLDivElement>(null);
  const load = useRef(more.load);
  useEffect(() => {
    load.current = more.load;
  });
  useEffect(() => {
    const element = mark.current;
    if (element === null || more.failed || more.isReading) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) load.current();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [more.failed, more.isReading]);
  return (
    <div data-slot='notice-more'>
      <div ref={mark} aria-hidden data-slot='notice-more-mark' />
      {more.failed ? <p role='alert'>공고를 더 불러오지 못했어요</p> : null}
      <LoadingButton variant='secondary' loading={more.loading} onClick={more.load}>
        {more.failed ? '다시 시도' : '더 보기'}
      </LoadingButton>
    </div>
  );
}
