/**
 * @module 책임: 오늘 수집 새 공고 한 줄 — 기관과 공고 이름 / 공고지역, 기초금액 / `HH:MM 받음` — 을 그린다. 줄 앞 링크가 공고 상세로 간다.
 */
import Link from 'next/link';

import { cn } from '@/shared/lib/cn';
import { buildAuctionRoute } from '@/routing/auction';

import type { NoticeRowView } from '../utils/present-today-lists';

export function NewNoticeRow({ row }: { readonly row: NoticeRowView }) {
  return (
    <div className='today-row h-full rounded-row border-b border-line px-3 text-table hover:bg-press'>
      <div className='flex min-w-0 flex-col gap-0.5'>
        <p className='flex min-w-0 items-baseline gap-2'>
          <Link
            href={buildAuctionRoute({ auctionId: row.auctionId })}
            className='min-w-0 shrink-0 truncate font-semibold text-ink-1 hover:underline'
          >
            {row.school}
            {/* 같은 기관의 공고가 여럿이면 링크 이름이 같아진다. 낭독에는 공고 이름을 붙여 가른다. */}
            {row.title === null ? null : <span className='sr-only'> {row.title}</span>}
          </Link>
          {row.title === null ? null : (
            <span className='min-w-0 truncate text-ink-2'>{row.title}</span>
          )}
        </p>
        <p className='truncate text-ink-3'>{row.region}</p>
      </div>
      <div className='flex flex-col items-end gap-0.5 tabular-nums'>
        <span className='font-semibold text-ink-1'>{row.amount}</span>
        <ArrivedTime text={row.arrived} fresh={row.fresh} />
      </div>
    </div>
  );
}

/** `HH:MM 받음`. 마지막 회차에 막 들어온 줄은 파랑 굵은 글로 둔다 — 색만으로 말하지 않게 낭독에는 `새로`를 더한다. */
export function ArrivedTime({ text, fresh }: { readonly text: string; readonly fresh: boolean }) {
  return (
    <span className={cn(fresh ? 'font-semibold text-brand-strong' : 'text-ink-3')}>
      {text}
      {fresh ? <span className='sr-only'>, 새로 들어옴</span> : null}
    </span>
  );
}
