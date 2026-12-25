/**
 * @module 책임: 이 학교 지금 열린 공고 판 — 공고마다 마감·남은 시간, 공고 이름과 사실 한 줄, 고른 사업장의 값 칸 — 을 그린다. 열린 공고가
 * 없으면 그 한 줄, 못 읽었으면 읽기 실패 한 덩이다.
 */
'use client';

import Link from 'next/link';

import { BidValueCell } from '@/entities/bid-value-cell/components/bid-value-cell';
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { ReadFailure } from '@/shared/ui/empty-state';

import { usePickedBusiness } from '@/app/(workspace)/organizations/[organizationId]/_hooks/use-picked-business';
import type {
  OpenNoticeRow,
  OpenNoticesView,
  SchoolBusiness
} from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';
import { useRefreshOnReturn } from '../hooks/use-refresh-on-return';

function Value({
  row,
  picked
}: {
  readonly row: OpenNoticeRow;
  readonly picked: SchoolBusiness | null;
}) {
  const cell = picked === null ? undefined : row.values?.[picked.businessId];
  return (
    <span className='grid justify-items-end gap-0.5 text-right'>
      {cell === undefined ? (
        <span className='text-table text-ink-3'>–</span>
      ) : (
        <BidValueCell cell={cell} />
      )}
      {picked === null ? null : (
        <span className='max-w-24 truncate text-table text-ink-3 sm:max-w-40'>{picked.name}</span>
      )}
    </span>
  );
}

function Rows({
  rows,
  businesses
}: {
  readonly rows: readonly OpenNoticeRow[];
  readonly businesses: readonly SchoolBusiness[];
}) {
  const { picked } = usePickedBusiness(businesses);
  useRefreshOnReturn(
    rows.some(({ values }) => Object.values(values ?? {}).some(({ kind }) => kind === 'not-opened'))
  );
  return (
    <ul className='-mx-2 grid'>
      {rows.map((row, index) => (
        <li key={row.auctionId}>
          <Link
            href={row.href}
            data-slot='school-open-row'
            className={cn(
              'grid min-h-14 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 rounded-row px-3 py-1.5 hover:bg-press sm:grid-cols-[minmax(6.5rem,7.5rem)_minmax(0,1fr)_auto]',
              index > 0 && 'border-t border-line'
            )}
          >
            <span className='col-span-full grid text-table font-semibold text-ink-1 tabular-nums sm:col-span-1'>
              <span>{row.closeText}</span>
              {row.leftText === null ? null : (
                <span className={row.soon ? 'text-caution' : undefined}>{row.leftText}</span>
              )}
            </span>
            <span className='grid min-w-0'>
              <span className='truncate text-table font-semibold text-ink-1'>{row.title}</span>
              <span className='truncate text-table text-ink-3 tabular-nums'>{row.detailText}</span>
            </span>
            <Value row={row} picked={picked} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function OpenNotices({
  view,
  businesses
}: {
  readonly view: OpenNoticesView;
  readonly businesses: readonly SchoolBusiness[];
}) {
  return (
    <section
      aria-labelledby='school-open-title'
      data-slot='school-open'
      className='grid min-w-0 grid-cols-1 content-start gap-2 rounded-panel bg-panel px-panel py-5 shadow-panel'
    >
      <div className='flex items-baseline justify-between gap-3'>
        <h2 id='school-open-title' className='text-label font-bold text-ink-1'>
          지금 열린 공고
        </h2>
        {view.kind === 'rows' && view.rows.length > 0 ? (
          <span className='text-table text-ink-3'>{formatCount(view.rows.length)}</span>
        ) : null}
      </div>
      {view.kind === 'failed' ? (
        <ReadFailure subject='열린 공고' />
      ) : view.rows.length === 0 ? (
        <p className='py-2 text-table text-ink-3'>지금 열린 공고가 없어요</p>
      ) : (
        <Rows rows={view.rows} businesses={businesses} />
      )}
    </section>
  );
}
