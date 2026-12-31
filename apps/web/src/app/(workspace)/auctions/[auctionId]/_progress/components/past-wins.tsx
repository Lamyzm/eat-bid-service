/** @module 책임: 사업장이 적어 표 아래가 빌 때 이 학교의 지난 공고를 최근 것부터 한 줄씩 적는다. */
import type { CSSProperties } from 'react';

import { formatCount, formatValuePercent } from '@/shared/lib/number-format';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { SheetTable } from '@/app/(workspace)/auctions/[auctionId]/_components/sheet-table';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

export function PastWins({
  rounds,
  firms
}: {
  readonly rounds: readonly Round[];
  /** 위의 표에 선 사업장 수다. 남은 높이를 줄들이 나눠 갖는다. */
  readonly firms: number;
}) {
  if (rounds.length === 0)
    return (
      <p className='pt-6 text-center text-control text-ink-3'>
        이 학교에는 아직 비교할 지난 낙찰이 없어요
      </p>
    );
  return (
    <div
      data-slot='past-wins'
      style={{ '--rounds': rounds.length, '--firms': firms } as CSSProperties}
    >
      <SheetTable label='이 학교 지난 낙찰'>
        <TableHeader>
          <TableRow>
            <TableHead scope='col'>개찰</TableHead>
            <TableHead scope='col' className='w-full text-left'>
              낙찰 업체
            </TableHead>
            <TableHead scope='col' className='@max-md/table:hidden'>
              하한
            </TableHead>
            <TableHead scope='col'>낙찰 값</TableHead>
            <TableHead scope='col' className='@max-xs/table:hidden'>
              참여
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rounds.toReversed().map(({ auctionId, monthDay, win, floor, failed, bidderCount }) => (
            <TableRow key={auctionId}>
              <TableHead scope='row' className='font-medium text-ink-2'>
                {monthDay}
              </TableHead>
              <TableCell className='max-w-0 truncate text-left font-semibold text-ink-1'>
                {win === null ? (failed ? '유찰' : '–') : win.name}
              </TableCell>
              <TableCell className='text-ink-2 @max-md/table:hidden'>
                {floor === null ? '–' : formatValuePercent(floor.text)}
              </TableCell>
              <TableCell className='font-bold text-plot-won-ink'>
                {win === null ? '–' : formatValuePercent(win.rate.text)}
              </TableCell>
              <TableCell className='text-ink-2 @max-xs/table:hidden'>
                {formatCount(bidderCount, '곳')}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </SheetTable>
    </div>
  );
}
