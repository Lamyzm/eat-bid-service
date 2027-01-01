/** @module 책임: 이 학교에 지난 1년 동안 자주 넣은 업체와 그 업체가 넣은 공고 수·낙찰 수를 그린다. */
'use client';

import type { OrganizationBiddersV1Response } from '@eatbid/contracts/api/v1/organizations';

import { formatCount } from '@/shared/lib/number-format';
import { shortFirmName } from '@/shared/lib/short-firm-name';
import { ReadFailure } from '@/shared/ui/empty-state';
import { Skeleton } from '@/shared/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { useNoticeBusinesses } from '@/app/(workspace)/work/_hooks/use-businesses';
import { useBidders } from '../hooks/use-school-record';
import { UNKNOWN_SCHOOL } from '../utils/record-words';

export function FrequentBidders({
  organizationId,
  rows
}: {
  readonly organizationId: string | null;
  readonly rows: number;
}) {
  const state = useBidders(organizationId);
  switch (state.kind) {
    case 'pending':
      return <Skeleton className='min-h-40 w-full flex-1' />;
    case 'failed':
      return (
        <div data-failed='read-failed'>
          <ReadFailure subject='자주 넣는 업체' onRetry={state.retry} />
        </div>
      );
    case 'ready':
      if (state.value === null) return <p data-slot='card-note'>{UNKNOWN_SCHOOL}</p>;
      return state.value.bidders.length === 0 ? (
        <p data-slot='card-note'>최근 1년 동안 이 학교에서 개찰한 공고가 없어요</p>
      ) : (
        <Bidders response={state.value} rows={rows} />
      );
  }
}

function Bidders({
  response,
  rows
}: {
  readonly response: OrganizationBiddersV1Response;
  readonly rows: number;
}) {
  const { businesses } = useNoticeBusinesses();
  const mine = new Set(businesses.map(({ supplierPartyId }) => supplierPartyId));
  return (
    <Table
      density='kit'
      aria-label={`이 학교에 자주 넣는 업체, 최근 1년 공고 ${formatCount(response.meta.auctionCount)}`}
      data-slot='bidders'
    >
      <TableHeader>
        <TableRow>
          <TableHead scope='col'>업체</TableHead>
          <TableHead scope='col'>넣은 공고</TableHead>
          <TableHead scope='col'>낙찰</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {response.bidders.slice(0, rows).map(({ supplierPartyId, name, bidCount, wonCount }) => (
          <TableRow key={supplierPartyId}>
            <TableHead scope='row'>
              {name === null ? '업체 이름 모름' : shortFirmName(name)}
              {mine.has(supplierPartyId) ? <small>내 사업장</small> : null}
            </TableHead>
            <TableCell>{formatCount(bidCount)}</TableCell>
            <TableCell>{wonCount === 0 ? '–' : formatCount(wonCount)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
