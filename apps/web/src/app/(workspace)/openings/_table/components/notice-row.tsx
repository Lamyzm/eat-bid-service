/** @module 책임: 표의 공고 한 줄을 그린다. 결과가 있는 공고는 네 값을, 아직 결과가 없는 공고는 개찰 시각을 보인다. 휴대폰에서는 이름 아래 둘째 줄에 참여 업체 수와 하한을 적는다. */
import Link from 'next/link';
import { memo } from 'react';

import type { MyEntry } from '@/app/(workspace)/openings/_utils/my-notices';
import type { BasePercent } from '@/app/(workspace)/openings/_utils/base-percent';
import { buildAuctionRoute } from '@/routing/auction';
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { Icons } from '@/shared/ui/icons';
import { TableCell, TableCellSub, TableHead, TableRow } from '@/shared/ui/table';

import type { TableLine } from '../utils/table-sections';

const WITHOUT_RESULT = new Set<string>(['scheduled', 'roster-pending', 'failed']);

export const NoticeRow = memo(function NoticeRow({ line }: { readonly line: TableLine }) {
  const { notice, mine } = line;
  const waiting = WITHOUT_RESULT.has(notice.standing);
  return (
    <TableRow data-auction={notice.auctionId} className='relative'>
      <TableHead
        scope='row'
        className='truncate py-1 text-left font-bold focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-brand focus-within:outline-solid'
      >
        <Link
          href={buildAuctionRoute({ auctionId: notice.auctionId })}
          // 줄마다 상세를 미리 받으면 표를 여는 것만으로 요청이 수십 번 나간다.
          prefetch={false}
          className='outline-none after:absolute after:inset-0'
        >
          {notice.school}
        </Link>
        <span className='ml-2 font-medium text-ink-2'>{notice.subject}</span>
        {waiting ? null : (
          <TableCellSub className='flex gap-x-2.5 text-ink-2 md:hidden'>
            <span>{countText(notice.bidderCount)}</span>
            <span>{notice.floor === null ? null : `하한 ${notice.floor.text}`}</span>
          </TableCellSub>
        )}
      </TableHead>
      {waiting ? (
        <>
          <TableCell aria-hidden colSpan={2} className='max-md:hidden' />
          <TableCell colSpan={2} className='text-ink-2'>
            <span className='md:mr-4'>{notice.openingTime} 개찰</span>
            <span
              aria-hidden
              className='inline-flex items-center font-bold text-ink-1 max-md:hidden'
            >
              공고 상세
              <Icons.chevronRight className='size-4' />
            </span>
          </TableCell>
        </>
      ) : (
        <>
          <TableCell className='font-semibold max-md:hidden'>
            {countText(notice.bidderCount)}
          </TableCell>
          <TableCell className='font-semibold max-md:hidden'>{notice.floor?.text}</TableCell>
          <ValueCell
            rate={notice.award?.rate ?? null}
            firm={notice.award?.name ?? null}
            none='결과 모름'
            className='text-caution'
          />
          <ValueCell
            rate={mine?.top?.rate ?? null}
            firm={firmOf(mine?.top ?? null)}
            none={null}
            className='text-plot-mine-ink'
          />
        </>
      )}
    </TableRow>
  );
});

const countText = (count: number | null) => (count === null ? null : formatCount(count, '곳'));
const firmOf = (entry: MyEntry | null) => entry?.firm ?? null;

function ValueCell({
  rate,
  firm,
  none,
  className
}: {
  readonly rate: BasePercent | null;
  readonly firm: string | null;
  /** 값이 없을 때 쓰는 글이다. */
  readonly none: string | null;
  readonly className: string;
}) {
  return (
    <TableCell className={cn('truncate pl-7.5 text-left max-md:pl-1.5', className)}>
      {rate === null ? (
        <span className='text-ink-2'>{none}</span>
      ) : (
        <span className='font-bold'>{rate.text}</span>
      )}
      {firm === null ? null : (
        <span className='ml-2 @max-5xl/table:ml-0 @max-5xl/table:block @max-5xl/table:truncate @max-5xl/table:text-table'>
          {firm}
        </span>
      )}
    </TableCell>
  );
}
