/** @module 책임: 이 학교에 지난 1년 동안 자주 넣은 업체와 그 업체가 넣은 공고 수·낙찰 수를 그린다. 내 사업장은 파란 글자다. */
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

const SHOWN = 8;

export function FrequentBidders({ organizationId }: { readonly organizationId: string | null }) {
  const state = useBidders(organizationId);
  switch (state.kind) {
    case 'pending':
      return <Skeleton className='mt-3 h-48 w-full' />;
    case 'failed':
      return <ReadFailure subject='자주 넣는 업체' onRetry={state.retry} />;
    case 'ready':
      return (
        <>
          <h4>이 학교에 자주 넣는 업체</h4>
          {state.value === null ? (
            <p data-slot='card-note'>{UNKNOWN_SCHOOL}</p>
          ) : state.value.bidders.length === 0 ? (
            <p data-slot='card-note'>최근 1년 동안 이 학교에서 개찰한 공고가 없어요</p>
          ) : (
            <Bidders response={state.value} />
          )}
        </>
      );
  }
}

function Bidders({ response }: { readonly response: OrganizationBiddersV1Response }) {
  const { businesses } = useNoticeBusinesses();
  const mine = new Set(businesses.map(({ supplierPartyId }) => supplierPartyId));
  return (
    <>
      <p data-slot='card-note'>최근 1년 {formatCount(response.meta.auctionCount)}</p>
      <Table density='kit' aria-label='이 학교에 자주 넣는 업체' data-slot='bidders'>
        <TableHeader>
          <TableRow>
            <TableHead scope='col'>업체</TableHead>
            <TableHead scope='col'>넣은 공고</TableHead>
            <TableHead scope='col'>낙찰</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {response.bidders.slice(0, SHOWN).map(({ supplierPartyId, name, bidCount, wonCount }) => (
            <TableRow key={supplierPartyId} data-mine={mine.has(supplierPartyId) || undefined}>
              <TableHead scope='row'>
                {name === null ? '업체 이름 모름' : shortFirmName(name)}
                {mine.has(supplierPartyId) ? <span className='sr-only'> 내 사업장</span> : null}
              </TableHead>
              <TableCell>{bidCount}</TableCell>
              <TableCell>{wonCount === 0 ? '–' : wonCount}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  );
}
