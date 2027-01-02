/** @module 책임: 공고 목록의 흰 판 — 머리와, 그 아래에서 스크롤하는 줄 — 을 그린다. 읽는 중, 못 읽음, 0건도 줄 자리에서 말한다. */
'use client';

import type { ReactNode, RefObject } from 'react';

import { ReadFailure } from '@/shared/ui/empty-state';
import type { DrawnRows } from '@/shared/ui/expand-board/use-draw-limit';
import { Skeleton } from '@/shared/ui/skeleton';

import { Refreshing } from '@/app/(workspace)/work/_components/read-face';
import type { NoticeRows } from '../hooks/use-notice-rows';
import type { PhoneRows } from '../hooks/use-phone-rows';
import { markShape } from '../utils/notice-marks';
import { NoMatches } from './no-matches';
import { NoticeGroups } from './notice-groups';
import './notices.css';

interface NoticeSheetProps {
  readonly rows: NoticeRows;
  /** 목록 판의 머리다. */
  readonly tools: ReactNode;
  /** 사업장마다의 값을 열로 세울 때 그 열 위에 선다. */
  readonly firmNames: ReactNode;
  /** 좁은 창에서 줄마다 값을 보일 사업장과, 접어 둔 공고를 편 사실이다. 첫 화면만 준다. */
  readonly phone?: PhoneRows;
  /** 줄을 나눠 그릴 때 준다. */
  readonly drawing?: DrawnRows;
  readonly onSelect: (id: string, opened: boolean, keyboard: boolean) => void;
  /** 줄이 스크롤하는 상자다. */
  readonly scroll?: RefObject<HTMLDivElement | null>;
}

export function NoticeSheet({ tools, scroll, ...rows }: NoticeSheetProps) {
  return (
    <section data-slot='notices-sheet' aria-label='공고 목록'>
      <div data-slot='notices-tools'>{tools}</div>
      <div ref={scroll} data-slot='notices-scroll'>
        <Rows {...rows} />
      </div>
    </section>
  );
}

function Rows({
  rows: { state, businesses, ownOf, countOn, shown },
  firmNames,
  phone,
  drawing,
  onSelect
}: Omit<NoticeSheetProps, 'tools' | 'scroll'>) {
  switch (state.kind) {
    case 'pending':
      return <RowsSkeleton />;
    case 'failed':
      return <ReadFailure subject={state.subject ?? '공고'} onRetry={state.retry} />;
    case 'ready':
      return state.value.notices.length === 0 ? (
        <NoMatches />
      ) : (
        <Refreshing active={state.refreshing}>
          <NoticeGroups
            list={state.value}
            ownOf={ownOf}
            shape={markShape(businesses.length)}
            columns={firmNames}
            countOn={countOn}
            shownId={shown === null || shown === 'waiting' ? null : shown.auctionAttemptId}
            phone={phone}
            drawing={drawing}
            onSelect={onSelect}
          />
        </Refreshing>
      );
  }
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
