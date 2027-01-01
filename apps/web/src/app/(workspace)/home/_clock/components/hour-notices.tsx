/** @module 책임: 시각 하나를 짚거나 눌렀을 때 뜨는 작은 판의 내용 — 시각과 건수, 남은 시간이나 결과, 그 시각의 학교 — 을 그린다. 학교를 누르면 그 공고로 간다. */
'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

import { Icons } from '@/shared/ui/icons';

import { useAuctionRoute } from '@/app/(workspace)/home/_hooks/use-auction-route';
import type { HourSlot } from '../utils/day-board';
import type { DayNotice } from '../utils/day-notices';
import { noticeWord } from '../utils/notice-word';
import { NoticeStatus } from './notice-status';

export function HourNotices({
  slot,
  note,
  more,
  isMany,
  title
}: {
  readonly slot: HourSlot;
  /** 제목 오른쪽의 한마디다. 할 말이 없으면 null이다. */
  readonly note: string | null;
  /** 목록 끝에 설, 읽지 않은 나머지 공고로 가는 줄이다. */
  readonly more: ReactNode;
  /** 사업장이 여럿인가다. */
  readonly isMany: boolean;
  /** 시각과 건수다. 판의 종류마다 읽기 도구에 이름을 주는 방법이 달라 부르는 쪽이 감싸서 준다. */
  readonly title: ReactNode;
}) {
  return (
    <>
      <div className='flex items-baseline justify-between gap-3 px-3 pt-2 pb-1.5'>
        {title}
        {note === null ? null : (
          <span className='text-label font-medium whitespace-nowrap text-ink-2'>{note}</span>
        )}
      </div>
      <ul>
        {slot.notices.map((notice) => (
          <li key={notice.auctionId}>
            <NoticeLink notice={notice} isMany={isMany} />
          </li>
        ))}
        {more}
      </ul>
    </>
  );
}

function NoticeLink({ notice, isMany }: { readonly notice: DayNotice; readonly isMany: boolean }) {
  const auctionRoute = useAuctionRoute();
  return (
    <Link
      href={auctionRoute(notice.auctionId)}
      className='flex min-h-11 items-center gap-2 rounded-cta px-3 py-1 hover:bg-press focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand focus-visible:outline-solid'
    >
      <span className='min-w-0 flex-1 truncate text-label text-ink-2' title={notice.subject.full}>
        <b className='mr-1 text-control font-bold text-ink-1'>{notice.organization}</b>{' '}
        {notice.subject.text}
      </span>
      <NoticeStatus word={noticeWord(notice, isMany)} />
      <Icons.chevronRight aria-hidden className='size-4 shrink-0 text-ink-3' />
    </Link>
  );
}
