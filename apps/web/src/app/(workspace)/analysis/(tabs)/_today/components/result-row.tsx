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
        {/* 자르는 일은 링크가 한다 — 감싼 문단이 자르면 키보드 초점 고리가 문단 경계에서 잘린다. 잘린 이름은 title이 다 보인다. */}
        <p className='min-w-0'>
          <Link
            href={buildAuctionRoute({ auctionId: row.auctionId })}
            title={row.item === null ? row.school : `${row.school} · ${row.item}`}
            className='block truncate font-semibold text-ink-1 hover:underline'
          >
            {row.item === null ? row.school : `${row.school} · ${row.item}`}
            {/* 같은 학교·품목의 공고가 여럿이면 링크 이름이 같아진다. 낭독에는 공고 이름을 붙여 가른다. */}
            {row.title === null ? null : <span className='sr-only'> {row.title}</span>}
          </Link>
        </p>
        <p className='flex min-w-0 items-baseline gap-1 text-ink-3'>
          <span className='min-w-0 truncate text-ink-2'>{row.winner}</span>
          {row.participants === null ? null : (
            <span className='shrink-0 tabular-nums'>
              {/* 가운뎃점은 눈에만 둔다 — 낭독기가 기호 이름을 읽지 않게 쉼표로 바꾼다. */}
              <span aria-hidden='true'>· </span>
              <span className='sr-only'>, </span>
              {row.participants}
            </span>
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
