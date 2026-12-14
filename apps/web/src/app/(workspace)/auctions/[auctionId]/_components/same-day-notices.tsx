/**
 * @module 책임: 오른쪽 칸 아래 `같은 날 이 학교 공고 N건 더` 판(공고마다 품목·금액·한 줄 사실과 그 공고 상세 링크)을 그린다.
 */
import Link from 'next/link';

import { formatCount } from '@/shared/lib/number-format';

import type { SameDayLine } from '../_utils/heading-view';

export function SameDayNotices({ lines }: { readonly lines: readonly SameDayLine[] }) {
  if (lines.length === 0) return null;
  return (
    <section
      aria-labelledby='same-day-title'
      data-slot='same-day'
      className='grid gap-3 rounded-panel bg-panel p-panel shadow-panel'
    >
      <h2 id='same-day-title' className='text-label font-bold text-ink-1'>
        같은 날 이 학교 공고 {formatCount(lines.length)} 더
      </h2>
      <ul className='grid gap-2'>
        {lines.map((line) => (
          <li key={line.auctionId}>
            <Link href={line.href} className='grid gap-0.5 rounded-row px-1 py-1 hover:bg-press'>
              <span className='flex items-baseline justify-between gap-3'>
                <span className='min-w-0 truncate text-label font-semibold text-ink-1'>
                  {line.title}
                </span>
                <span className='shrink-0 text-table text-ink-1 tabular-nums'>
                  {line.amountText}
                </span>
              </span>
              {line.detail === null ? null : (
                <span className='text-table text-ink-3 tabular-nums'>{line.detail}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
