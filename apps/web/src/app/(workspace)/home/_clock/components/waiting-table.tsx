/** @module 책임: 개찰을 기다리는 공고를 사업장마다 한 열로 세운 표다. 네 곳까지 이 꼴이고, 더 많으면 `waiting-list.tsx`가 맡는다. */
'use client';

import { formatValuePercent } from '@/shared/lib/number-format';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { NoticeName } from '@/app/(workspace)/home/_components/notice-name';
import { useHomeBusinesses } from '@/app/(workspace)/home/_hooks/use-home-businesses';
import type { WaitingNotice } from '@/app/(workspace)/home/_utils/notices';
import { waitingDetail } from '../utils/hour-sheet';

/** 표가 스스로 만드는 가로 스크롤 상자를 풀어야 머리가 자료 판의 스크롤에 붙는다. 열이 넷까지라 옆으로 넘치지 않는다. */
const STICKY_HEAD =
  '[&_[data-slot=table-container]]:overflow-visible [&_thead]:sticky [&_thead]:top-0 [&_thead]:z-1 [&_thead]:bg-panel';

export function WaitingTable({
  notices,
  columns
}: {
  readonly notices: readonly WaitingNotice[];
  readonly columns: readonly string[];
}) {
  const { businesses, nameOf } = useHomeBusinesses();
  const single = businesses.length === 1;
  return (
    <div className={STICKY_HEAD}>
      <Table density='kit'>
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
                  className='h-auto pb-2 align-bottom break-keep whitespace-normal first:pl-2 first:text-right @lg/table:min-w-24'
                >
                  {nameOf(businessId)}
                </TableHead>
              ))}
            </TableRow>
          )}
        </TableHeader>
        <TableBody>
          {notices.map((notice) => (
            <TableRow key={notice.auctionId}>
              <TableHead scope='row' className='h-auto w-full max-w-0 py-2.75 first:pl-2.5'>
                <NoticeName auctionId={notice.auctionId} organization={notice.organization} />
                <span className='block truncate text-label font-medium text-ink-3'>
                  {waitingDetail(notice)}
                </span>
              </TableHead>
              {columns.map((businessId) => {
                const rate = notice.bids.find((bid) => bid.businessId === businessId)?.rate ?? null;
                return (
                  <TableCell
                    key={businessId}
                    className='h-auto text-control font-bold text-brand-strong sm:text-subhead'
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
      </Table>
    </div>
  );
}
