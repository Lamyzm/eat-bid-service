/**
 * @module 책임: 오른쪽 칸 아래 `같은 날 이 학교 공고 N건 더` 판(공고마다 품목·금액 한 줄, 개찰 뒤면 그 아래 사실 두 줄, 그 공고 상세 링크)을 그린다.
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
      className='grid min-w-0 grid-cols-1 gap-2 rounded-panel bg-panel p-panel shadow-panel'
    >
      <h2 id='same-day-title' className='text-label font-bold text-ink-1'>
        같은 날 이 학교 공고 {formatCount(lines.length)} 더
      </h2>
      {/* 판 폭(오른쪽 칸)보다 긴 글은 끝을 말줄임으로 둔다. 금액은 줄이지 않아 판 밖으로 밀려 잘리지 않는다. */}
      <ul className='-mx-2 grid min-w-0 grid-cols-1'>
        {lines.map((line) => (
          <li key={line.auctionId} className='min-w-0'>
            <Link
              href={line.href}
              className='flex min-h-13 min-w-0 items-center gap-2.5 rounded-row px-2 py-1.5 hover:bg-press'
            >
              <span className='grid min-w-0 flex-1'>
                <span className='truncate text-label font-semibold text-ink-1'>
                  {line.itemText}
                </span>
                {line.detail.map((text) => (
                  <span key={text} className='truncate text-label text-ink-3 tabular-nums'>
                    {text}
                  </span>
                ))}
              </span>
              <span className='shrink-0 text-label font-medium text-ink-1 tabular-nums'>
                {line.amountText}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
