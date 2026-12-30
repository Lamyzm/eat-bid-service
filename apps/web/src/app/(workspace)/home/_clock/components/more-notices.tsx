/** @module 책임: 공고가 아주 많은 날, 시계 칸이 읽지 않은 나머지 공고로 가는 줄을 그린다. 누르면 넣을 공고 화면이 그날을 고른 채 열린다. */
import Link from 'next/link';

import { buildWorkRoute } from '@/routing/work';
import { formatCount } from '@/shared/lib/number-format';
import { Icons } from '@/shared/ui/icons';

import type { HourSlot } from '../utils/day-board';

export function MoreNotices({
  slot: { count, notices },
  day
}: {
  readonly slot: Pick<HourSlot, 'count' | 'notices'>;
  readonly day: string;
}) {
  const left = count - notices.length;
  return left <= 0 ? null : (
    <li>
      <Link
        href={buildWorkRoute({ day })}
        className='flex min-h-11 items-center gap-2 rounded-cta px-3 py-1 hover:bg-press focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand focus-visible:outline-solid'
      >
        <span className='flex-1 text-label font-semibold text-ink-2'>{formatCount(left)} 더</span>
        <Icons.chevronRight aria-hidden className='size-4 shrink-0 text-ink-3' />
      </Link>
    </li>
  );
}
