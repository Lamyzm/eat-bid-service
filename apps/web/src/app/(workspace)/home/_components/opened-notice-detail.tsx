/**
 * @module 책임: 개찰한 공고 줄을 폈을 때의 내용 — 사업장마다 넣은 값과 eatbid 값의 표, 하한, 공고와 낙찰 업체로 가는 링크 — 을 그린다. 한 곳만 넣은 공고는 내
 * 값이 접은 줄에 이미 있어 표 없이 eatbid 값만 더한다.
 */
'use client';

import { buildFirmRoute } from '@/routing/firm';
import { formatBidValuePercent, formatValuePercent } from '@/shared/lib/number-format';
import { SheetLink } from '@/shared/ui/expand-board/sheet-link';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { useAuctionRoute } from '../_hooks/use-auction-route';
import { useHomeBusinesses } from '../_hooks/use-home-businesses';
import { useHomeScope } from '../_hooks/use-home-scope';
import { firmNameOf } from '../_utils/firm-name';
import type { OpenedNotice } from '../_utils/notices';
import { replayRouteOf } from '../_utils/replay-route';

// 표의 양 끝을 접은 줄의 학교 이름과 값에 맞춘다.
const EDGES = 'first:pl-0 last:pr-0';
const HEAD = `h-7 border-0 font-medium text-ink-3 ${EDGES}`;
const CELL = `h-7 border-0 text-label font-semibold ${EDGES}`;

export function OpenedNoticeDetail({ notice }: { readonly notice: OpenedNotice }) {
  const { bids, floorRate } = notice;
  const eatbidRate = bids.length === 1 ? (bids[0]?.eatbidRate ?? null) : null;
  return (
    <div className='grid gap-3 px-2.5 pb-3'>
      {bids.length === 1 ? null : <BidTable notice={notice} />}
      <div className='flex flex-wrap items-center gap-x-5 gap-y-3 text-label tabular-nums'>
        {eatbidRate === null ? null : (
          <span className='font-semibold text-eatbid'>
            eatbid 값 {formatBidValuePercent(eatbidRate)}
          </span>
        )}
        {floorRate === null ? null : (
          <span className='text-ink-3'>하한 {formatValuePercent(floorRate)}</span>
        )}
        <div className='ml-auto flex flex-wrap gap-x-5 gap-y-3'>
          <NoticeLinks notice={notice} />
        </div>
      </div>
    </div>
  );
}

function BidTable({ notice: { bids, organization } }: { readonly notice: OpenedNotice }) {
  const { nameOf } = useHomeBusinesses();
  return (
    <Table density='kit' aria-label={`${organization} 사업장별 값`}>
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
        {bids.map(({ businessId, rate, eatbidRate }) => (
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
  );
}

function NoticeLinks({ notice }: { readonly notice: OpenedNotice }) {
  const { auctionId, organization, result, winner } = notice;
  const { firmPages } = useHomeScope();
  const auctionRoute = useAuctionRoute();
  // 내가 낙찰받은 공고의 낙찰 업체는 내 사업장이라 업체 화면으로 잇지 않는다.
  const rival = firmPages && result !== 'won' ? winner : null;
  const replay = replayRouteOf(notice);
  return (
    <>
      {rival === null || rival.supplierPartyId === null ? null : (
        <SheetLink href={buildFirmRoute({ supplierPartyId: rival.supplierPartyId })}>
          {firmNameOf(rival.name)} 보기
        </SheetLink>
      )}
      {replay === null ? null : (
        // 좁은 창에서는 다시 보기가 서지 못해 공고 상세가 열린다. 그 길은 옆에 있다.
        <span className='max-lg:hidden'>
          <SheetLink href={replay}>
            <span className='sr-only'>{organization} </span>다시 보기
          </SheetLink>
        </span>
      )}
      <SheetLink href={auctionRoute(auctionId)}>
        <span className='sr-only'>{organization} </span>공고 보기
      </SheetLink>
    </>
  );
}
