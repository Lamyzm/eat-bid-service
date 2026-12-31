/** @module 책임: 공고마다 실제로 넣은 값과 `eatbid 추천`, 그 값이면 몇 등이었는지를 표로 그린다. 낙찰 자리는 바탕을 칠하고 하한미달은 흐린 글이다. */
import { cn } from '@/shared/lib/cn';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { SheetTable } from '@/app/(workspace)/auctions/[auctionId]/_components/sheet-table';
import { rateDigits } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { ReplayCell, ReplaySheet } from '../utils/replay-rows';
import { NoticeCells, NoticeHeads, Small } from './notice-cells';

export function ReplayTable({ sheet: { lines, rows } }: { readonly sheet: ReplaySheet }) {
  return (
    <SheetTable label='공고마다 넣은 값과 등수'>
      <TableHeader>
        <TableRow>
          <NoticeHeads />
          {lines.map(({ key, name }) => (
            <TableHead key={key} scope='col' className='max-w-28 truncate'>
              {name}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ auctionId, cells, ...notice }) => (
          <TableRow key={auctionId}>
            <NoticeCells {...notice} />
            {lines.map(({ key, mine }, index) => (
              <ValueCell key={key} cell={cells[index] ?? null} mine={mine} />
            ))}
          </TableRow>
        ))}
      </TableBody>
    </SheetTable>
  );
}

function ValueCell({ cell, mine }: { readonly cell: ReplayCell | null; readonly mine: boolean }) {
  if (cell === null) return <TableCell className='text-ink-3'>–</TableCell>;
  const { rate, won, low, place } = cell;
  return (
    <TableCell
      className={cn(
        'font-bold',
        won
          ? 'rounded-row bg-plot-won-weak text-ink-1 group-hover/row:bg-plot-won-weak'
          : low
            ? 'text-ink-2'
            : mine
              ? 'text-plot-mine-ink'
              : 'text-plot-k2-ink'
      )}
    >
      {rateDigits(rate)}
      <Small className={won ? 'font-bold text-ink-1' : undefined}>{place ?? '–'}</Small>
    </TableCell>
  );
}
