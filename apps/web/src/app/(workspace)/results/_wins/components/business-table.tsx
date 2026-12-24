/** @module 책임: 사업장마다 넣은 공고, 낙찰, 낙찰률, 하한 위, 하한미달, 그 외(있을 때만), 낙찰 금액, 고른 방식의 낙찰을 표로 그린다. 좁은 판에서는 가운데 열을 이름 아래 한 줄로 옮긴다. */
'use client';

import type { ValueMethod } from '@eatbid/contracts/api/v1/me';

import { cn } from '@/shared/lib/cn';
import { formatEokWon, groupDigits } from '@/shared/lib/number-format';
import { Skeleton } from '@/shared/ui/skeleton';
import {
  TableBody,
  TableCell,
  TableCellSub,
  TableHead,
  TableHeader,
  TableRow
} from '@/shared/ui/table';

import { BoardTable } from '@/app/(workspace)/results/_components/board-table';
import { FirmLink } from '@/app/(workspace)/results/_components/firm-link';
import { useBoardBusinesses } from '@/app/(workspace)/results/_hooks/use-board-businesses';
import { METHOD_NAME } from '@/app/(workspace)/results/_utils/methods';
import type { ReadState } from '@/app/(workspace)/results/_utils/read-state';
import { OTHERS, othersCount } from '@/app/(workspace)/results/_utils/results';
import { shareText } from '@/app/(workspace)/results/_utils/share';
import type { BusinessReplays } from '../hooks/use-business-replays';
import type { BusinessWins } from '../utils/present-wins';

const WIDE = '@max-lg/table:hidden';

export function BusinessTable({
  businesses,
  method,
  replays
}: {
  readonly businesses: readonly BusinessWins[];
  readonly method: ValueMethod;
  readonly replays: ReadState<BusinessReplays>;
}) {
  const { businesses: known } = useBoardBusinesses();
  const hasOthers = businesses.some(({ figures }) => othersCount(figures) > 0);
  return (
    <BoardTable className='[&_:is(th,td)]:px-1'>
      <TableHeader>
        <TableRow>
          <TableHead scope='col'>사업장</TableHead>
          <TableHead scope='col' className='w-14'>
            넣은 공고
          </TableHead>
          <TableHead scope='col' className='w-9'>
            낙찰
          </TableHead>
          <TableHead scope='col' className={cn('w-13', WIDE)}>
            낙찰률
          </TableHead>
          <TableHead scope='col' className={cn('w-13', WIDE)}>
            하한 위
          </TableHead>
          <TableHead scope='col' className={cn('w-14', WIDE)}>
            하한미달
          </TableHead>
          {hasOthers ? (
            <TableHead scope='col' className={cn('w-11', WIDE)}>
              {OTHERS}
            </TableHead>
          ) : null}
          <TableHead scope='col' className={cn('w-20', WIDE)}>
            낙찰 금액
          </TableHead>
          <TableHead scope='col' className='w-20'>
            {method === 'selected' ? 'eatbid' : METHOD_NAME[method]} 낙찰
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {businesses.map(({ businessId, name, figures }) => {
          const amount = figures.wonAmount?.amount;
          const wonAmount = figures.won === 0 || amount === undefined ? '–' : formatEokWon(amount);
          return (
            <TableRow key={businessId}>
              <TableHead scope='row' className='py-1'>
                <span className='flex'>
                  <FirmLink
                    supplierPartyId={
                      known.find((business) => business.businessId === businessId)
                        ?.supplierPartyId ?? null
                    }
                    name={name}
                    className='text-label'
                  />
                </span>
                <TableCellSub className='@lg/table:hidden'>
                  낙찰률 {shareText(figures.won, figures.entered)}, 하한미달{' '}
                  {groupDigits(figures.belowFloor)}건
                </TableCellSub>
              </TableHead>
              <TableCell>{groupDigits(figures.entered)}</TableCell>
              <TableCell className='font-bold text-caution'>{groupDigits(figures.won)}</TableCell>
              <TableCell className={WIDE}>{shareText(figures.won, figures.entered)}</TableCell>
              <TableCell className={WIDE}>{groupDigits(figures.aboveFloor)}</TableCell>
              <TableCell className={WIDE}>{groupDigits(figures.belowFloor)}</TableCell>
              {hasOthers ? (
                <TableCell className={WIDE}>{groupDigits(othersCount(figures))}</TableCell>
              ) : null}
              <TableCell className={WIDE}>{wonAmount}</TableCell>
              <TableCell className='font-bold text-eatbid'>
                <Replayed state={replays} businessId={businessId} />
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </BoardTable>
  );
}

function Replayed({
  state,
  businessId
}: {
  readonly state: ReadState<BusinessReplays>;
  readonly businessId: string;
}) {
  switch (state.kind) {
    case 'pending':
      return <Skeleton className='ml-auto h-lh w-6' />;
    case 'failed':
      return <span className='font-medium text-ink-3'>불러오지 못함</span>;
    case 'ready':
      return <span>{groupDigits(state.value.get(businessId) ?? '–')}</span>;
  }
}
