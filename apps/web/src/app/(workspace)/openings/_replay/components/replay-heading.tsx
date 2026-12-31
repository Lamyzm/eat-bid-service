/** @module 책임: 다시 보는 공고의 제목 줄이다. 그날의 하루 그림으로 돌아가는 단추, 학교와 공고 제목과 공고 상세 링크, 사실 줄, 앞뒤 공고 단추를 놓는다. */
'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

import { useLast } from '@/app/(workspace)/openings/_hooks/use-last';
import { noticeFacts } from '@/app/(workspace)/openings/_utils/notice-facts';
import { buildAuctionRoute } from '@/routing/auction';
import { dateText } from '@/shared/lib/kst-text';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import type { ReplayVisit } from '../hooks/use-replay';

export function ReplayHeading({
  day,
  replay: { target, open, close }
}: {
  readonly day: string;
  readonly replay: ReplayVisit;
}) {
  // 닫혀 사라지는 동안에도 글이 남아 있게 한다.
  const shown = useLast(target ?? undefined);
  if (shown === undefined) return null;
  const { notice } = shown.item;
  return (
    <div className='flex h-full items-center gap-4'>
      <Button
        variant='neutral'
        className='h-11 rounded-cta pr-4 pl-2.75 text-control font-bold'
        onClick={close}
      >
        <Icons.chevronLeft aria-hidden />
        {dateText(day)} 개찰
      </Button>
      <div className='min-w-0 flex-1'>
        <div className='flex items-baseline gap-2.5 leading-7.5 whitespace-nowrap'>
          <h1 className='flex min-w-0 items-baseline gap-2.5'>
            <span className='shrink-0 text-title leading-7.5 font-extrabold tracking-tight text-ink-1'>
              {notice.school}
            </span>
            <span className='truncate text-control font-medium text-ink-2'>{notice.title}</span>
          </h1>
          <Link
            href={buildAuctionRoute({ auctionId: notice.auctionId })}
            className='inline-flex shrink-0 items-center rounded-chip text-control font-bold text-ink-1 underline-offset-4 hover:underline'
          >
            공고 상세
            <Icons.chevronRight aria-hidden className='size-4' />
          </Link>
        </div>
        <ul className='flex h-5.5 flex-wrap gap-x-3.5 overflow-hidden text-control leading-5.5 whitespace-nowrap text-ink-2'>
          {noticeFacts(notice).map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
      </div>
      <div className='flex shrink-0 gap-1'>
        <NeighborButton label='이전 공고' auctionId={shown.previousId} onOpen={open}>
          <Icons.chevronLeft aria-hidden />
        </NeighborButton>
        <NeighborButton label='다음 공고' auctionId={shown.nextId} onOpen={open}>
          <Icons.chevronRight aria-hidden />
        </NeighborButton>
      </div>
    </div>
  );
}

function NeighborButton({
  label,
  auctionId,
  onOpen,
  children
}: {
  readonly label: string;
  /** 양 끝이면 null이고 단추가 꺼진다. */
  readonly auctionId: string | null;
  readonly onOpen: (auctionId: string) => void;
  readonly children: ReactNode;
}) {
  return (
    <Button
      variant='neutral'
      size='icon'
      className='rounded-full text-ink-2 aria-disabled:opacity-35'
      aria-label={label}
      // 맨 끝 공고까지 넘겨 단추가 꺼져도 초점은 남는다.
      focusableWhenDisabled
      disabled={auctionId === null}
      onClick={() => {
        if (auctionId !== null) onOpen(auctionId);
      }}
    >
      {children}
    </Button>
  );
}
