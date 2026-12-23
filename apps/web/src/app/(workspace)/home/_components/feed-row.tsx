/**
 * @module 책임: 전국 칸의 자료 판이 함께 쓰는 줄 — 학교와 값, 그 아래 세부와 오른쪽 짧은 글 — 과 읽는 동안의 뼈대를 그린다. 새 줄이 끼어도 아래가 밀리지 않게
 * 줄 높이가 정해져 있어 두 줄을 넘지 않는다(`feed.css`).
 */
import type { ReactNode } from 'react';

import { Skeleton } from '@/shared/ui/skeleton';

import './feed.css';
import { NoticeName } from './notice-name';

export function FeedRow({
  auctionId,
  organization,
  value,
  details,
  aside
}: {
  readonly auctionId: string;
  /** 학교 이름을 못 읽었으면 null이다. */
  readonly organization: string | null;
  readonly value: string;
  readonly details: readonly string[];
  readonly aside: ReactNode;
}) {
  return (
    <div data-slot='feed-row' className='border-b border-line px-2.5'>
      <div className='flex items-center justify-between gap-3'>
        <NoticeName auctionId={auctionId} organization={organization ?? '기관 이름 모름'} />
        <b className='shrink-0 text-subhead font-bold tracking-tight tabular-nums'>{value}</b>
      </div>
      <div className='flex items-center justify-between gap-3 text-label text-ink-3'>
        <p className='flex shrink-0 gap-x-3 tabular-nums'>
          {details.map((detail) => (
            <span key={detail}>{detail}</span>
          ))}
        </p>
        <div
          data-slot='feed-row-aside'
          className='min-w-0 overflow-x-clip text-ellipsis whitespace-nowrap'
        >
          {aside}
        </div>
      </div>
    </div>
  );
}

export function FeedRowsSkeleton() {
  return (
    <div aria-busy='true'>
      {[0, 1, 2, 3, 4, 5].map((row) => (
        <div key={row} data-slot='feed-row' className='border-b border-line px-2.5'>
          <Skeleton className='h-5 w-2/5' />
          <Skeleton className='mt-2 h-4 w-3/5' />
        </div>
      ))}
    </div>
  );
}
