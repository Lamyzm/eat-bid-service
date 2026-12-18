/**
 * @module 책임: 이 학교 지난 낙찰 표(개찰·기초금액·하한선·낙찰 값·하한선과 차이·참여·낙찰 업체)를 그림과 같은 줄로 그린다. 처음에는 여섯 줄만
 * 두고 `N건 모두 보기`로 편다(개찰 뒤 줄인 판은 펴지 않는다). 고른 사업장이 있으면 첫 칸에 그 사업장의 줄 앞 모양을 단다.
 */
'use client';

import { useState } from 'react';

import { RowMark } from '@/entities/row-mark/components/row-mark';
import { formatCount } from '@/shared/lib/number-format';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/shared/ui/table';

import type { PastRow } from '../utils/past-view';

const FIRST_ROWS = 6;

export function PastAwardsTable({
  rows,
  caption,
  picked,
  showFloor,
  expandable = true,
  thisText = '이 공고'
}: {
  readonly rows: readonly PastRow[];
  readonly caption: string;
  /** 줄 앞 모양을 달 사업장이다. 개찰 뒤 표는 내 결과 칸이 따로 있어 두지 않는다. */
  readonly picked: { readonly businessId: string; readonly name: string } | null;
  readonly showFloor: boolean;
  /** 개찰 뒤 아래 판은 최근 여섯 줄만 보이는 줄인 판이라(core9 시안) 펴지 않는다. 다 보려면 학교 화면으로 간다. */
  readonly expandable?: boolean;
  /** 짚은 줄(`isThis`) 표지 글이다. 유찰 공고는 자신이 지난 낙찰에 없어 같은 날 공고를 짚는다. */
  readonly thisText?: string;
}) {
  const [open, setOpen] = useState(false);
  const shown = open ? rows : rows.slice(0, FIRST_ROWS);
  return (
    <div className='grid gap-2'>
      <Table density='kit' data-slot='past-awards-table'>
        <TableCaption className='sr-only'>{caption}</TableCaption>
        <TableHeader>
          <TableRow>
            {picked === null ? null : (
              <TableHead className='w-24 text-left'>
                <span className='block truncate'>{picked.name}</span>
              </TableHead>
            )}
            <TableHead className={picked === null ? 'text-left' : undefined}>개찰</TableHead>
            <TableHead className='max-md:hidden'>기초금액</TableHead>
            {showFloor ? <TableHead className='max-md:hidden'>하한선</TableHead> : null}
            <TableHead>낙찰 값</TableHead>
            <TableHead>하한선과 차이</TableHead>
            <TableHead className='max-md:hidden'>참여</TableHead>
            <TableHead className='text-left max-md:hidden'>낙찰 업체</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((row) => {
            const mark = picked === null ? undefined : row.marks[picked.businessId];
            return (
              <TableRow key={row.auctionId}>
                {picked === null ? null : (
                  <TableCell className='text-left'>
                    {mark === undefined ? null : <RowMark kind={mark} />}
                  </TableCell>
                )}
                <TableCell
                  className={
                    picked === null
                      ? 'text-left font-semibold text-ink-1'
                      : 'font-semibold text-ink-1'
                  }
                >
                  {row.dateText}
                  {row.isThis ? (
                    <Badge variant='kit' className='ml-2'>
                      {thisText}
                    </Badge>
                  ) : null}
                </TableCell>
                <TableCell className='max-md:hidden'>{row.baseText}</TableCell>
                {showFloor ? (
                  <TableCell className='max-md:hidden'>{row.floorText}</TableCell>
                ) : null}
                <TableCell>{row.winningText}</TableCell>
                <TableCell>{row.gapText}</TableCell>
                <TableCell className='max-md:hidden'>{row.bidderText}</TableCell>
                <TableCell className='max-w-48 text-left text-ink-2 max-md:hidden'>
                  <span className='flex min-w-0 items-center gap-2'>
                    <span className='truncate'>{row.winnerMine ?? row.winnerName ?? '–'}</span>
                    {row.winnerMine === null ? null : <Badge variant='kit'>내 사업장</Badge>}
                  </span>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      {expandable && rows.length > FIRST_ROWS ? (
        <Button
          variant='chip'
          className='w-fit'
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? '접기' : `${formatCount(rows.length)} 모두 보기`}
        </Button>
      ) : null}
    </div>
  );
}
