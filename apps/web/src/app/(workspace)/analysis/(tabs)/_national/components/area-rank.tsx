/**
 * @module 책임: 넓은 창 전국 탭의 `공고 많은 지역` 판을 그린다 — 전국 참가제한지역을 공고 많은 순으로, 판이 넓을수록 여러 줄기로 나눠 둔다.
 */
import Link from 'next/link';

import { AreaFigure } from '@/entities/area-figure/components/area-figure';
import { formatCount } from '@/shared/lib/number-format';

import type { AreaTableRow } from '../utils/present-national';

// 표가 아니라 줄기로 나뉘는 목록인 까닭: 넓은 창(7680)에서 한 표를 판 폭만큼 펴면 칸 사이가 비고, 줄 수만 늘리면 판이 길어진다.
// 줄마다 이름·시도 | 공고 | 낙찰 값 가운데 셋이라 줄기 하나(22rem) 안에서 읽힌다. 줄기 수는 판 폭이 정한다(national-screen.css).
export function AreaRank({ rows }: { readonly rows: readonly AreaTableRow[] }) {
  return (
    <ol className='national-rank-list'>
      {rows.map((row, index) => (
        <li
          key={row.id}
          className='grid min-h-row grid-cols-[2rem_minmax(0,1fr)_auto_auto] items-center gap-x-3 border-b border-line px-3 text-table'
        >
          <span className='text-ink-3 tabular-nums'>{index + 1}</span>
          <span className='truncate'>
            <Link href={row.href} className='font-semibold text-ink-1 hover:underline'>
              {row.name}
            </Link>
            <span className='ml-1.5 text-ink-3'>{row.sido}</span>
          </span>
          <span className='text-end font-medium text-ink-1 tabular-nums'>
            <span className='sr-only'>낙찰 공고 </span>
            {formatCount(row.auctionCount)}
          </span>
          <span className='w-20 text-end font-medium text-ink-1 tabular-nums'>
            <span className='sr-only'>낙찰 값 가운데 </span>
            <AreaFigure figure={row.median} />
          </span>
        </li>
      ))}
    </ol>
  );
}
