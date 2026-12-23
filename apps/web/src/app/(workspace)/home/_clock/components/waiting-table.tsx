/**
 * @module 책임: 개찰을 기다리는 공고를 사업장마다 한 열로 세운 표다. 개찰 시각이 여럿이어도 표는 하나라 열 머리를 되풀이하지 않는다. 네 곳까지 이 꼴이고, 더 많으면
 * `waiting-list.tsx`가 맡는다.
 */
'use client';

import { formatValuePercent } from '@/shared/lib/number-format';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { NoticeName } from '@/app/(workspace)/home/_components/notice-name';
import { SheetTable } from '@/app/(workspace)/home/_components/sheet-table';
import { useHomeBusinesses } from '@/app/(workspace)/home/_hooks/use-home-businesses';
import type { WaitingNotice } from '@/app/(workspace)/home/_utils/notices';
import type { TimeGroup } from '../utils/opening-list';
import { TimeLabel } from './time-section';
import { WaitingDetail } from './waiting-detail';

export function WaitingTable({
  groups,
  columns,
  pointed
}: {
  readonly groups: readonly TimeGroup<WaitingNotice>[];
  readonly columns: readonly string[];
  readonly pointed: string | null;
}) {
  const { businesses, nameOf } = useHomeBusinesses();
  const single = businesses.length === 1;
  return (
    <SheetTable aria-label='개찰을 기다리는 공고'>
      <TableHeader>
        <TableRow>
          <TableHead scope='col' rowSpan={single ? 1 : 2} className='align-bottom first:pl-2.5'>
            학교
          </TableHead>
          <TableHead
            scope='colgroup'
            colSpan={columns.length}
            className='font-bold text-brand-strong'
          >
            내가 넣은 값
          </TableHead>
        </TableRow>
        {single ? null : (
          <TableRow>
            {columns.map((businessId) => (
              <TableHead
                key={businessId}
                scope='col'
                className='h-auto px-1.5 pb-2 align-bottom break-keep whitespace-normal first:pl-2 first:text-right @lg/table:min-w-24 @lg/table:px-cell'
              >
                {nameOf(businessId)}
              </TableHead>
            ))}
          </TableRow>
        )}
      </TableHeader>
      {groups.map((group) => (
        <TableBody key={group.time} data-opening-hour={group.hour} data-opening-time={group.time}>
          <TableRow variant='group'>
            <TableHead
              scope='rowgroup'
              colSpan={columns.length + 1}
              aria-current={group.time === pointed ? 'true' : undefined}
              className='h-auto border-b-0 pt-3.5 first:pl-2.5'
            >
              <TimeLabel group={group} pointed={group.time === pointed} />
            </TableHead>
          </TableRow>
          {group.notices.map((notice) => (
            <TableRow key={notice.auctionId} data-waiting=''>
              <TableHead
                scope='row'
                className='h-auto w-full max-w-0 py-2.75 first:pl-2.5 short:py-2'
              >
                <NoticeName auctionId={notice.auctionId} organization={notice.organization} />
                <WaitingDetail
                  notice={notice}
                  className='block whitespace-normal @lg/table:truncate'
                />
              </TableHead>
              {columns.map((businessId) => {
                const rate = notice.bids.find((bid) => bid.businessId === businessId)?.rate ?? null;
                return (
                  <TableCell
                    key={businessId}
                    className='h-auto px-1.5 text-control font-bold text-brand-strong @lg/table:px-cell @lg/table:text-subhead'
                  >
                    {rate === null ? (
                      <span className='font-normal text-ink-3'>–</span>
                    ) : (
                      formatValuePercent(rate)
                    )}
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      ))}
    </SheetTable>
  );
}
