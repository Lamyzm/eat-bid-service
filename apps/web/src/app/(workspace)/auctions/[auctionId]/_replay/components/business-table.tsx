/** @module 책임: 내 사업장마다 비교한 공고, 내 낙찰, eatbid 값이었다면의 낙찰과 차이를 표로 그린다. 줄을 누르면 화면의 기준 사업장이 바뀐다. */
import type { CSSProperties } from 'react';

import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { SheetTable } from '@/app/(workspace)/auctions/[auctionId]/_components/sheet-table';
import type { BusinessCount, BusinessYearRow } from '../utils/business-years';
import { REPLAY_NAME } from '../utils/tile';

/** 판이 좁으면 셈으로 나오는 열부터 뺀다. 넓으면 남는 폭을 이름 열이 다 갖지 않고 열마다 나눈다. */
const GAP = '@max-md/table:hidden @md/table:w-[15%]';

export function BusinessTable({
  rows,
  standingId,
  onPick
}: {
  readonly rows: readonly BusinessYearRow[];
  readonly standingId: string;
  readonly onPick: (businessId: string) => void;
}) {
  return (
    <div
      data-slot='business-years'
      aria-busy={rows.some(({ counted }) => counted === 'waiting')}
      style={{ '--rows': rows.length } as CSSProperties}
    >
      <SheetTable label='사업장마다 내 낙찰과 eatbid 값이었다면 낙찰'>
        <TableHeader>
          <TableRow>
            <TableHead scope='col' className='max-sm:pl-2'>
              사업장
            </TableHead>
            <TableHead scope='col' className='@md/table:w-[18%]'>
              비교한 공고
            </TableHead>
            <TableHead scope='col' className='@md/table:w-[16%]'>
              내 낙찰
            </TableHead>
            <TableHead scope='col' className='@md/table:w-[24%]'>
              {REPLAY_NAME}
            </TableHead>
            <TableHead scope='col' className={GAP}>
              차이
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <BusinessLine
              key={row.businessId}
              row={row}
              isPicked={row.businessId === standingId}
              onPick={onPick}
            />
          ))}
        </TableBody>
      </SheetTable>
    </div>
  );
}

function BusinessLine({
  row: { businessId, name, counted },
  isPicked,
  onPick
}: {
  readonly row: BusinessYearRow;
  readonly isPicked: boolean;
  readonly onPick: (businessId: string) => void;
}) {
  const textOf = (key: keyof BusinessCount) =>
    counted === 'waiting' ? (
      // 마우스를 올린 줄의 바탕이 뼈대의 기본 색과 같아 한 단 짙게 둔다.
      <Skeleton className='ml-auto h-4 w-9 bg-line' />
    ) : (
      (counted?.[key] ?? '–')
    );
  return (
    <TableRow data-picked={isPicked || undefined} className='relative'>
      <TableHead scope='row' className='w-full max-w-0 min-w-21 max-sm:pl-2 @md/table:w-auto'>
        {/* 줄 어디를 눌러도 이 단추가 받는다. */}
        <Button
          variant='ghost'
          interaction='quiet'
          aria-pressed={isPicked}
          className='h-auto max-w-full justify-start rounded-focus p-0 text-control font-bold text-ink-1 hover:bg-transparent after:absolute after:inset-0 focus-visible:ring-0 focus-visible:after:rounded-row focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand'
          onClick={() => onPick(businessId)}
        >
          <span className='truncate' title={name}>
            {name}
          </span>
        </Button>
      </TableHead>
      <TableCell className='text-ink-2'>{textOf('compared')}</TableCell>
      <TableCell className='text-control font-bold text-plot-won-ink'>{textOf('won')}</TableCell>
      <TableCell className='text-control font-bold text-plot-k2-ink'>
        {textOf('replayWon')}
      </TableCell>
      <TableCell className={cn('text-ink-2', GAP)}>{textOf('gap')}</TableCell>
    </TableRow>
  );
}
