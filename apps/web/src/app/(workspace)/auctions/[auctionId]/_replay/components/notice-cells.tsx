/** @module 책임: 공고마다 줄이 서는 두 표가 함께 쓰는 앞 세 칸 — 개찰일과 참여 업체 수, 하한, 실제 낙찰 — 과 값 아래 작은 글이 붙는 칸을 그린다. */
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { TableCell, TableHead } from '@/shared/ui/table';

import { rateDigits, type Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';

/** 휴대폰에서는 다섯 열이 판을 넘는다. 하한보다 낮은 값은 칸이 `하한미달`이라고 말하므로 하한 열을 뺀다. */
const FLOOR = '@max-md/table:hidden';

export function NoticeHeads() {
  return (
    <>
      <TableHead scope='col' className='text-left'>
        개찰일
      </TableHead>
      <TableHead scope='col' className={FLOOR}>
        하한
      </TableHead>
      <TableHead scope='col'>실제 낙찰</TableHead>
    </>
  );
}

export function NoticeCells({
  date,
  bidderCount,
  floor,
  win
}: {
  readonly date: string;
  readonly bidderCount: number;
  readonly floor: Rate | null;
  readonly win: { readonly rate: Rate; readonly name: string } | null;
}) {
  return (
    <>
      <TableHead scope='row' className='text-left text-label font-bold text-ink-1'>
        {date}
        <Small>{formatCount(bidderCount, '곳')}</Small>
      </TableHead>
      <TableCell className={cn('font-bold', FLOOR)}>
        {floor === null ? '–' : rateDigits(floor)}
      </TableCell>
      <TableCell className='font-bold text-plot-won-ink'>
        {win === null ? (
          '–'
        ) : (
          <>
            {rateDigits(win.rate)}
            <Small className='ml-auto max-w-24 truncate'>{win.name}</Small>
          </>
        )}
      </TableCell>
    </>
  );
}

export function Small({
  className,
  children
}: {
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <small className={cn('block text-table leading-snug font-medium text-ink-2', className)}>
      {children}
    </small>
  );
}
