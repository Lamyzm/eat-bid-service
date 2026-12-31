/** @module 책임: 표의 공고 한 줄을 그린다. 결과가 있는 공고는 네 값을, 아직 결과가 없는 공고는 개찰 시각을 보인다. 휴대폰에서는 이름 아래 둘째 줄에 참여 업체 수와 하한을 적는다. */
import Link from 'next/link';
import { memo } from 'react';

import type { NoticeLinks } from '@/app/(workspace)/openings/_hooks/use-notice-links';
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { Icons } from '@/shared/ui/icons';
import { TableCell, TableCellSub, TableHead, TableRow } from '@/shared/ui/table';

import { awardCell, type ValueText } from '../utils/award-cell';
import type { TableLine } from '../utils/table-sections';

const WITHOUT_RESULT = new Set<string>(['scheduled', 'roster-pending', 'failed']);

export const NoticeRow = memo(function NoticeRow({
  line,
  links
}: {
  readonly line: TableLine;
  /** 붙들어 둔 것이어야 한다. 새로 만들면 모든 행을 다시 그린다. */
  readonly links: NoticeLinks;
}) {
  const { notice, mine } = line;
  const top = mine?.top ?? null;
  const waiting = WITHOUT_RESULT.has(notice.standing);
  return (
    <TableRow data-auction={notice.auctionId} className='relative scroll-mt-14'>
      <TableHead
        scope='row'
        className='truncate py-1 text-left font-bold focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-brand focus-within:outline-solid'
      >
        <Link
          href={links.routeOf(notice)}
          // 줄마다 상세를 미리 받으면 표를 여는 것만으로 요청이 수십 번 나간다.
          prefetch={false}
          onClick={(event) => {
            // 새 탭이나 새 창으로 열려는 누르기는 브라우저에 맡긴다.
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            if (links.openHere(notice)) event.preventDefault();
          }}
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
            {...awardCell(notice.award)}
            className='text-caution'
            firmClassName='text-ink-2'
          />
          <ValueCell
            value={top?.rate.text ?? null}
            known
            firm={top?.firm ?? null}
            className='text-plot-mine-ink'
          />
        </>
      )}
    </TableRow>
  );
});

const countText = (count: number | null) => (count === null ? null : formatCount(count, '곳'));

function ValueCell({
  value,
  known,
  firm,
  className,
  firmClassName
}: ValueText & {
  readonly className: string;
  /** 이름을 값과 다른 색으로 적을 때만 준다. */
  readonly firmClassName?: string;
}) {
  return (
    <TableCell className={cn('truncate pl-7.5 text-left max-md:pl-1.5', className)}>
      {value === null ? null : (
        <span className={known ? 'mr-2 font-bold' : 'text-ink-2'}>{value}</span>
      )}
      {firm === null ? null : (
        <span
          className={cn(
            '@max-5xl/table:block @max-5xl/table:truncate @max-5xl/table:text-table',
            firmClassName
          )}
        >
          {firm}
        </span>
      )}
    </TableCell>
  );
}
