/** @module 책임: 펼친 목록 칸 — 왼쪽 공고 목록과 오른쪽 고른 공고 카드 — 를 잇는다. 휴대폰에서는 카드가 줄을 누를 때 아래에서 올라오는 판이 된다. */
'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import type { OpenAuction } from '@/api/auctions';
import { belowQuery } from '@/shared/lib/breakpoints';
import { ReadFailure } from '@/shared/ui/empty-state';
import { Sheet, SheetContent, SheetTitle } from '@/shared/ui/sheet';
import { Skeleton } from '@/shared/ui/skeleton';

import { Refreshing } from '@/app/(workspace)/work/_components/read-face';
import { useNoticeList } from '@/app/(workspace)/work/_hooks/use-notice-list';
import { useCountOn } from '@/app/(workspace)/work/_hooks/use-count-on';
import { useNoticeOwn, useShownBusinesses } from '@/app/(workspace)/work/_hooks/use-notice-own';
import { useShownNotice } from '../hooks/use-shown-notice';
import { standingLine, type NoticeOwn } from '@/app/(workspace)/work/_utils/notice-own';
import { markShape } from '../utils/notice-marks';
import { NoMatches } from './no-matches';
import { NoticeCard } from './notice-card';
import { NoticeGroups } from './notice-groups';
import { NoticeTitle } from './notice-title';
import './notices.css';
import './notice-card.css';

const NONE: readonly OpenAuction[] = [];

/** 카드에서 고른 사업장이다. 다른 공고를 고르면 그 공고에서 먼저 설 사업장을 `standingLine`이 다시 정한다. */
export interface PickedBusiness {
  readonly noticeId: string;
  readonly businessId: string;
}

function standingOf(own: NoticeOwn, noticeId: string, picked: PickedBusiness | null) {
  return own.kind === 'ready'
    ? standingLine(own.lines, picked?.noticeId === noticeId ? picked.businessId : null)
    : undefined;
}

export function NoticesFull({
  tools,
  otherAreas,
  firmNames,
  selectedId,
  picked,
  onSelect,
  onPick
}: {
  /** 목록 판의 머리다. */
  readonly tools: ReactNode;
  /** 거른 공고가 없을 때 카드 자리에 선다. */
  readonly otherAreas: ReactNode;
  /** 사업장마다의 값을 열로 세울 때 그 열 위에 선다. */
  readonly firmNames: ReactNode;
  /** 고른 공고다. 없거나 목록에서 빠졌으면 `useShownNotice`가 정한다. */
  readonly selectedId: string | null;
  readonly picked: PickedBusiness | null;
  readonly onSelect: (id: string) => void;
  readonly onPick: (picked: PickedBusiness) => void;
}) {
  const state = useNoticeList();
  const list = state.kind === 'ready' ? state.value : null;
  const notices = list?.notices ?? NONE;
  const businesses = useShownBusinesses();
  const ownOf = useNoticeOwn(notices, businesses);
  const countOn = useCountOn(list?.total ?? 0);
  const [sheet, setSheet] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const returning = useRef(selectedId !== null);
  const shown = useShownNotice(list, selectedId, ownOf);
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
    const row = box?.querySelector(`[aria-current='true']`)?.closest('li');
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
          <NoMatches />
        ) : (
          <Refreshing active={state.refreshing}>
            <NoticeGroups
              list={state.value}
              ownOf={ownOf}
              shape={markShape(businesses.length)}
              columns={firmNames}
              countOn={countOn}
              selectedId={notice?.auctionAttemptId ?? null}
              onSelect={select}
            />
          </Refreshing>
        );
    }
  };
  const own = notice === null ? null : ownOf(notice.auctionAttemptId);
  const standing =
    notice === null || own === null ? undefined : standingOf(own, notice.auctionAttemptId, picked);
  const title =
    notice === null ? null : (
      <NoticeTitle notice={notice} businessId={standing?.businessId ?? null} />
    );
  const card = (heading: ReactNode) =>
    notice === null || own === null || list === null ? null : (
      <NoticeCard
        notice={notice}
        title={heading}
        own={own}
        standing={standing}
        firms={businesses.length}
        today={list.today}
        asOf={list.asOf}
        onPick={(businessId) => onPick({ noticeId: notice.auctionAttemptId, businessId })}
      />
    );
  const none = list !== null && notices.length === 0;
  const isFailed = state.kind === 'failed';
  const side = () => {
    if (isFailed) return null;
    if (none) return otherAreas;
    return (
      <aside data-slot='notice-card' aria-label='고른 공고'>
        {notice === null
          ? (state.kind === 'pending' || shown === 'waiting') && <CardWaiting />
          : card(
              <h3 ref={heading} tabIndex={-1}>
                {title}
              </h3>
            )}
      </aside>
    );
  };
  return (
    <div data-slot='notices-full' data-alone={isFailed || list?.openTotal === 0 || undefined}>
      <section data-slot='notices-sheet' aria-label='공고 목록'>
        {tools}
        <div ref={scroll} data-slot='notices-scroll'>
          {rows()}
        </div>
      </section>
      {side()}
      {/* 색 이름은 판 안의 칸에만 걸린다. 판 밖에 그려지는 이 판에는 따로 단다. */}
      <Sheet open={sheet && notice !== null} onOpenChange={setSheet}>
        <SheetContent side='bottom' data-notice-sheet='' data-tile-tone='blue'>
          {card(<SheetTitle>{title}</SheetTitle>)}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function CardWaiting() {
  return (
    <div data-slot='card-waiting' aria-busy='true'>
      <span className='sr-only'>고른 공고를 불러오는 중</span>
      <Skeleton className='h-9 w-48' />
      <Skeleton className='mt-2 h-5 w-4/5' />
      <Skeleton className='mt-6 h-28 w-full' />
      <Skeleton className='mt-6 min-h-40 w-full flex-1' />
    </div>
  );
}

function RowsSkeleton() {
  return (
    <div aria-busy='true' className='flex flex-col gap-1.5 py-1.5'>
      <span className='sr-only'>공고를 불러오는 중</span>
      {Array.from({ length: 9 }, (_, index) => (
        <Skeleton key={index} className='h-12 w-full shrink-0' />
      ))}
    </div>
  );
}
