/** @module 책임: 펼친 목록 칸 — 왼쪽 표 판과 오른쪽 고른 공고 카드 — 를 잇는다. 휴대폰에서는 카드가 줄을 누를 때 아래에서 올라오는 판이 된다. */
'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import type { OpenAuction } from '@/api/auctions';
import { belowQuery } from '@/shared/lib/breakpoints';
import { ReadFailure } from '@/shared/ui/empty-state';
import { Sheet, SheetContent, SheetTitle } from '@/shared/ui/sheet';
import { Skeleton } from '@/shared/ui/skeleton';

import { NoNotices } from '@/app/(workspace)/work/_components/no-notices';
import { Refreshing } from '@/app/(workspace)/work/_components/read-face';
import { useCountOn } from '../hooks/use-count-on';
import { useEntered } from '../hooks/use-entered';
import { useNoticeList } from '@/app/(workspace)/work/_hooks/use-notice-list';
import { useNoticeValues } from '../hooks/use-notice-values';
import { useShownNotice } from '../hooks/use-shown-notice';
import { NoticeCard } from './notice-card';
import { NoticeTable } from './notice-table';
import { NoticeTitle } from './notice-title';
import './notices.css';

const NONE: readonly OpenAuction[] = [];

export function NoticesFull({
  tools,
  selectedId,
  onSelect
}: {
  /** 표 판의 머리다. */
  readonly tools: ReactNode;
  /** 고른 공고다. 없거나 목록에서 빠졌으면 `useShownNotice`가 정한다. */
  readonly selectedId: string | null;
  readonly onSelect: (id: string) => void;
}) {
  const state = useNoticeList();
  const list = state.kind === 'ready' ? state.value : null;
  const notices = list?.notices ?? NONE;
  const values = useNoticeValues(notices);
  const enteredBy = useEntered();
  const countOn = useCountOn(list?.total ?? 0);
  const [sheet, setSheet] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const returning = useRef(selectedId !== null);
  const shown = useShownNotice(list, selectedId, values);
  const notice = shown === 'waiting' ? null : shown;
  const select = useCallback(
    (id: string, opened: boolean, keyboard: boolean) => {
      onSelect(id);
      if (!opened) return;
      if (window.matchMedia(belowQuery('lg')).matches) setSheet(true);
      else if (keyboard) heading.current?.focus();
    },
    [onSelect]
  );
  // 다른 칸을 보고 돌아왔을 때 고른 줄이 보이는 자리에서 다시 선다. `scrollIntoView`는 첫 Tab이 출발하는 자리까지 그 줄로 옮겨
  // `본문으로 건너뛰기`를 지나치게 하므로 상자만 움직인다.
  useEffect(() => {
    // 아직 고르지 않았으면 목록은 맨 위에서 시작한다.
    if (!returning.current) return;
    const box = scroll.current;
    const row = box?.querySelector(`[aria-current='true']`)?.closest('tr');
    if (!box || !row) return;
    const below = row.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom;
    if (below > 0) box.scrollTop += below;
  }, []);

  const rows = () => {
    switch (state.kind) {
      case 'pending':
        return <RowsSkeleton />;
      case 'failed':
        return <ReadFailure subject={state.subject ?? '공고'} onRetry={state.retry} />;
      case 'ready':
        return notices.length === 0 ? (
          <NoNotices />
        ) : (
          <Refreshing active={state.refreshing}>
            <NoticeTable
              list={state.value}
              values={values}
              enteredBy={enteredBy}
              countOn={countOn}
              selectedId={notice?.auctionAttemptId ?? null}
              onSelect={select}
            />
          </Refreshing>
        );
    }
  };
  const card =
    notice === null || list === null ? null : (
      <NoticeCard
        notice={notice}
        value={values(notice.auctionAttemptId)}
        enteredBy={enteredBy(notice.auctionAttemptId)}
        today={list.today}
      />
    );
  return (
    <div data-slot='notices-full'>
      <section data-slot='notices-sheet' aria-label='공고 목록'>
        {tools}
        <div ref={scroll} data-slot='notices-scroll'>
          {rows()}
        </div>
      </section>
      <aside data-slot='notice-card' aria-label='고른 공고'>
        {notice === null ? (
          (state.kind === 'pending' || shown === 'waiting') && <CardWaiting />
        ) : (
          <>
            <h3 ref={heading} tabIndex={-1}>
              <NoticeTitle notice={notice} />
            </h3>
            {card}
          </>
        )}
      </aside>
      <NoticeSheet notice={notice} open={sheet} onOpenChange={setSheet}>
        {card}
      </NoticeSheet>
    </div>
  );
}

function NoticeSheet({
  notice,
  open,
  onOpenChange,
  children
}: {
  readonly notice: OpenAuction | null;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly children: ReactNode;
}) {
  return (
    <Sheet open={open && notice !== null} onOpenChange={onOpenChange}>
      <SheetContent side='bottom' data-notice-sheet=''>
        <SheetTitle>{notice === null ? '' : <NoticeTitle notice={notice} />}</SheetTitle>
        {children}
      </SheetContent>
    </Sheet>
  );
}

function CardWaiting() {
  return (
    <>
      <Skeleton className='h-6 w-40' />
      <Skeleton className='mt-3 h-20 w-full' />
      <Skeleton className='mt-3 h-21 w-full' />
    </>
  );
}

function RowsSkeleton() {
  return (
    <div aria-busy='true' className='flex flex-col gap-1.5 py-1.5'>
      <span className='sr-only'>공고를 불러오는 중</span>
      {Array.from({ length: 9 }, (_, index) => (
        <Skeleton key={index} className='h-10 w-full shrink-0' />
      ))}
    </div>
  );
}
