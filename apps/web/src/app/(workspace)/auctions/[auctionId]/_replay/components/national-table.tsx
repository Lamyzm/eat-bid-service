/** @module 책임: 기준 사업장이 넣은 공고가 없는 학교에서 공고마다 전국 값과 실제 낙찰을 표로 견준다. */
import { cn } from '@/shared/lib/cn';
import { formatPercentPointDelta } from '@/shared/lib/number-format';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { SheetTable } from '@/app/(workspace)/auctions/[auctionId]/_components/sheet-table';
import { NATIONAL_NAME } from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import { rateDigits } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { NationalRow } from '../utils/national-rows';
import { NoticeCells, NoticeHeads, Small } from './notice-cells';

export function NationalTable({ rows }: { readonly rows: readonly NationalRow[] }) {
  return (
    <SheetTable label='공고마다 전국 값과 실제 낙찰'>
      <TableHeader>
        <TableRow>
          <NoticeHeads />
          <TableHead scope='col'>{NATIONAL_NAME}</TableHead>
          <TableHead scope='col'>낙찰과의 차이</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ auctionId, national, low, gap, date, bidderCount, floor, win }) => (
          <TableRow key={auctionId}>
            <NoticeCells date={date} bidderCount={bidderCount} floor={floor} win={win} />
            <TableCell className={cn('font-bold', low ? 'text-ink-2' : 'text-plot-national-ink')}>
              {rateDigits(national)}
              {low ? <Small>하한미달</Small> : null}
            </TableCell>
            <TableCell>{formatPercentPointDelta(gap.text)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </SheetTable>
  );
}
