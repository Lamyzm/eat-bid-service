/**
 * @module 책임: 오늘 수집 개찰 결과 한 줄 — `학교 · 품목` / 낙찰 업체 실명과 참여 수, 낙찰 값 / `10:00 개찰 · 10:05 받음` — 을 그린다.
 */
import Link from 'next/link';

import { buildAuctionRoute } from '@/routing/auction';

import type { ResultRowView } from '../utils/present-today-lists';
import { ArrivedTime } from './new-notice-row';

export function ResultRow({ row }: { readonly row: ResultRowView }) {
  return (
    <div className='today-row h-full rounded-row border-b border-line px-3 text-table hover:bg-press'>
      <div className='flex min-w-0 flex-col gap-0.5'>
        <p className='min-w-0 truncate'>
          <Link
            href={buildAuctionRoute({ auctionId: row.auctionId })}
            className='font-semibold text-ink-1 hover:underline'
          >
            {row.item === null ? row.school : `${row.school} · ${row.item}`}
            {/* 같은 학교·품목의 공고가 여럿이면 링크 이름이 같아진다. 낭독에는 공고 이름을 붙여 가른다. */}
            {row.title === null ? null : <span className='sr-only'> {row.title}</span>}
          </Link>
        </p>
        <p className='flex min-w-0 items-baseline gap-1 text-ink-3'>
          <span className='min-w-0 truncate text-ink-2'>{row.winner}</span>
          {row.participants === null ? null : (
            <span className='shrink-0 tabular-nums'>· {row.participants}</span>
          )}
        </p>
      </div>
      <div className='flex flex-col items-end gap-0.5 tabular-nums'>
        <span className='font-semibold text-ink-1'>{row.awarded}</span>
        <ArrivedTime text={row.times} fresh={row.fresh} />
      </div>
    </div>
  );
}
