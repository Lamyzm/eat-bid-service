/** @module 책임: 자료 판에서 공고 하나를 부르는 이름(학교)과 공고 상세로 가는 링크를 그린다. */
'use client';

import Link from 'next/link';

import { cn } from '@/shared/lib/cn';
import { Icons } from '@/shared/ui/icons';

import { useAuctionRoute } from '../_hooks/use-auction-route';

export function NoticeName({
  auctionId,
  organization,
  className
}: {
  readonly auctionId: string;
  readonly organization: string;
  readonly className?: string;
}) {
  const auctionRoute = useAuctionRoute();
  return (
    <Link
      href={auctionRoute(auctionId)}
      // 글줄은 그대로 두고 누름 자리만 32px로 넓힌다. 바로 아래 줄에 업체 링크가 서므로 위로만 넓힌다.
      className={cn(
        'group/name relative inline-flex max-w-full min-w-0 items-center gap-0.5 rounded-focus text-subhead font-bold tracking-tight underline-offset-4 after:absolute after:-inset-x-1 after:-top-2 after:bottom-0 hover:underline focus-visible:outline-2 focus-visible:outline-brand focus-visible:outline-solid',
        className
      )}
    >
      <span className='min-w-0 truncate'>{organization}</span>
      <Icons.chevronRight aria-hidden className='size-4 shrink-0 text-ink-3' />
    </Link>
  );
}
