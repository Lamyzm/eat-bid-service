/** @module 책임: 개찰한 공고 줄을 폈을 때의 내용 — 사업장마다 넣은 값과 eatbid 값의 표, 하한, 공고와 낙찰 업체로 가는 링크 — 을 그린다. */
'use client';

import { buildAuctionRoute } from '@/routing/auction';
import { buildFirmRoute } from '@/routing/firm';
import { formatBidValuePercent, formatValuePercent } from '@/shared/lib/number-format';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { useHomeBusinesses } from '../_hooks/use-home-businesses';
import { useHomeScope } from '../_hooks/use-home-scope';
import { firmNameOf } from '../_utils/firm-name';
import type { OpenedNotice } from '../_utils/notices';
import { SheetLink } from './sheet-link';

const HEAD = 'h-7 border-0 font-medium text-ink-3';
const CELL = 'h-7 border-0 text-label font-semibold';

export function OpenedNoticeDetail({ notice }: { readonly notice: OpenedNotice }) {
  const { nameOf } = useHomeBusinesses();
  return (
    <div className='px-2.5 pb-3'>
      <Table density='kit' aria-label={`${notice.organization} 사업장별 값`}>
        <TableHeader>
          <TableRow>
            <TableHead scope='col' className={HEAD}>
              사업장
            </TableHead>
            <TableHead scope='col' className={HEAD}>
              내 값
            </TableHead>
            <TableHead scope='col' className={HEAD}>
              eatbid 값
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {notice.bids.map(({ businessId, rate, eatbidRate }) => (
            <TableRow key={businessId}>
              <TableHead scope='row' className={`${CELL} w-full max-w-0 truncate text-ink-1`}>
                {nameOf(businessId)}
              </TableHead>
              <TableCell className={`${CELL} text-brand-strong`}>
                {rate === null ? '–' : formatValuePercent(rate)}
              </TableCell>
              <TableCell className={`${CELL} text-eatbid`}>
                {eatbidRate === null ? '–' : formatBidValuePercent(eatbidRate)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <div className='mt-3 flex flex-wrap items-center gap-x-5 gap-y-3 px-2 text-label'>
        {notice.floorRate === null ? null : (
          <span className='mr-auto text-ink-3 tabular-nums'>
            하한 {formatValuePercent(notice.floorRate)}
          </span>
        )}
        <NoticeLinks notice={notice} />
      </div>
    </div>
  );
}

function NoticeLinks({
  notice: { auctionId, organization, result, winner }
}: {
  readonly notice: OpenedNotice;
}) {
  const { firmPages } = useHomeScope();
  // 내가 낙찰받은 공고의 낙찰 업체는 내 사업장이라 업체 화면으로 잇지 않는다.
  const rival = firmPages && result !== 'won' ? winner : null;
  return (
    <>
      {rival === null || rival.supplierPartyId === null ? null : (
        <SheetLink href={buildFirmRoute({ supplierPartyId: rival.supplierPartyId })}>
          {firmNameOf(rival.name)} 보기
        </SheetLink>
      )}
      <SheetLink href={buildAuctionRoute({ auctionId })}>
        <span className='sr-only'>{organization} </span>공고 보기
      </SheetLink>
    </>
  );
}
