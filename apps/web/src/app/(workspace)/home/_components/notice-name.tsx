/** @module 책임: 자료 판에서 공고 하나를 부르는 이름(학교)과 공고 상세로 가는 링크를 그린다. */
import Link from 'next/link';

import { buildAuctionRoute } from '@/routing/auction';
import { cn } from '@/shared/lib/cn';
import { Icons } from '@/shared/ui/icons';

export function NoticeName({
  auctionId,
  organization,
  className
}: {
  readonly auctionId: string;
  readonly organization: string;
  readonly className?: string;
}) {
  return (
    <Link
      href={buildAuctionRoute({ auctionId })}
      className={cn(
        'group/name inline-flex max-w-full min-w-0 items-center gap-0.5 rounded-focus text-subhead font-bold tracking-tight underline-offset-4 hover:underline',
        className
      )}
    >
      <span className='min-w-0 truncate'>{organization}</span>
      <Icons.chevronRight aria-hidden className='size-4 shrink-0 text-ink-3' />
    </Link>
  );
}
