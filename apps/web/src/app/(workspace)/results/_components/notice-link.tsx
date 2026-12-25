/** @module 책임: 펼친 칸에서 공고 상세로 가는 학교 이름 링크를 그린다. 이름이 길면 줄이고 화살표는 남긴다. */
import Link from 'next/link';
import type { ComponentProps } from 'react';

import { buildAuctionRoute } from '@/routing/auction';
import { cn } from '@/shared/lib/cn';
import { Icons } from '@/shared/ui/icons';

export const QUIET_LINK =
  'inline-flex max-w-full min-w-0 items-center rounded-focus font-bold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-brand focus-visible:outline-solid';

export function NoticeLink({
  auctionId,
  name,
  className,
  ...link
}: Pick<ComponentProps<typeof Link>, 'prefetch' | 'tabIndex'> & {
  readonly auctionId: string;
  readonly name: string;
  readonly className?: string;
}) {
  return (
    <Link href={buildAuctionRoute({ auctionId })} className={cn(QUIET_LINK, className)} {...link}>
      <span title={name} className='truncate'>
        {name}
      </span>
      <Icons.chevronRight aria-hidden className='size-4 shrink-0 text-ink-3' />
    </Link>
  );
}
