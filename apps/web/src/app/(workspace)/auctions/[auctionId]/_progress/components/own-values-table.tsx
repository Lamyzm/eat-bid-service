/** @module 책임: 사업장마다 넣은 값, eatbid 값, 둘의 차이를 표로 그린다. 보일 값이 없는 열은 두지 않는다. */
import { NO_VALUE_WORD } from '@/entities/auction-ledger/utils/result-words';
import { cn } from '@/shared/lib/cn';
import { formatPercentPointDelta, formatValuePercent } from '@/shared/lib/number-format';
import { Icons } from '@/shared/ui/icons';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { SheetTable } from '@/app/(workspace)/auctions/[auctionId]/_components/sheet-table';
import {
  modelNameOf,
  NATIONAL_MODEL
} from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import { wonText } from '@/app/(workspace)/auctions/[auctionId]/_utils/won';
import { valueSheet, type EatbidCell, type MoneyRate, type OwnValue } from '../utils/own-values';

export function OwnValuesTable({ rows }: { readonly rows: readonly OwnValue[] }) {
  const { entered, showEatbid, eatbidHead, tagged } = valueSheet(rows);
  const showBid = entered > 0;
  return (
    <SheetTable label='사업장마다 넣은 값과 eatbid 값'>
      <TableHeader>
        <TableRow>
          <TableHead scope='col'>사업장</TableHead>
          {showBid ? <TableHead scope='col'>넣은 값</TableHead> : null}
          {showEatbid ? <TableHead scope='col'>{eatbidHead}</TableHead> : null}
          {showBid && showEatbid ? <TableHead scope='col'>차이</TableHead> : null}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ businessId, name, bid, eatbid, gap }) => (
          <TableRow key={businessId}>
            <TableHead
              scope='row'
              className='max-w-0 min-w-24 truncate max-sm:min-w-21 font-medium text-ink-1'
            >
              {name}
            </TableHead>
            {showBid ? (
              <TableCell className='py-2'>
                {bid === null ? <Empty /> : <Money value={bid} className='text-plot-mine-ink' />}
              </TableCell>
            ) : null}
            {showEatbid ? (
              <TableCell className='py-2'>
                <Eatbid cell={eatbid} tagged={tagged} />
              </TableCell>
            ) : null}
            {showBid && showEatbid ? (
              <TableCell className='font-semibold text-ink-1'>
                {gap === null ? <Empty /> : formatPercentPointDelta(gap.text)}
              </TableCell>
            ) : null}
          </TableRow>
        ))}
      </TableBody>
    </SheetTable>
  );
}

function Empty() {
  return <span className='text-ink-3'>–</span>;
}

function Money({ value, className }: { readonly value: MoneyRate; readonly className: string }) {
  return (
    <>
      <b className={cn('text-control font-bold', className)}>
        {formatValuePercent(value.rate.text)}
      </b>
      <span className='block text-table text-ink-3'>{wonText(value.amount)}</span>
    </>
  );
}

function Eatbid({ cell, tagged }: { readonly cell: EatbidCell; readonly tagged: boolean }) {
  switch (cell.kind) {
    case 'none':
      return <Empty />;
    case 'not-computed':
      return <span className='text-ink-3'>{NO_VALUE_WORD['not-computed']}</span>;
    case 'locked':
      return (
        <span data-value-locked='' className='inline-flex text-ink-3'>
          <Icons.lock aria-hidden className='size-4' />
          <span className='sr-only'>이용권 없음</span>
        </span>
      );
    case 'value': {
      const national = cell.modelId === NATIONAL_MODEL;
      return (
        <>
          {tagged && cell.modelId !== null ? (
            <span className='mr-1.5 rounded-badge bg-press px-1.5 py-0.5 text-table font-semibold text-ink-2 max-sm:mr-0 max-sm:ml-auto max-sm:block max-sm:w-fit'>
              {modelNameOf(cell.modelId)}
            </span>
          ) : null}
          <Money
            value={cell.value}
            className={national ? 'text-plot-national-ink' : 'text-plot-k2-ink'}
          />
        </>
      );
    }
  }
}
