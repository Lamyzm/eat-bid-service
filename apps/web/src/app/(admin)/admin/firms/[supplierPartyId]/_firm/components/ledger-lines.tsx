/**
 * @module 책임: 업체 장부의 공고 줄을 표로 그린다. 처음에는 옆의 연락 판들과 높이가 비슷한 만큼만 보이고 나머지는 눌러서 편다(#1689).
 */
'use client';

import { useId, useState } from 'react';

import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import type { LedgerLine } from '../utils/present-firm';

const FIRST_LINES = 12;
// 휴대폰 폭에서도 다섯 열이 옆으로 넘치지 않게 좁을 때는 칸 사이를 줄인다.
const CELL = 'px-2 @sm/ledger:px-3 first:ps-3.5 last:pe-3.5';
const HEAD = `${CELL} text-label font-medium text-ink-3`;
const NUMBER_HEAD = `${HEAD} text-right`;
// 표가 좁으면 개찰일이 기관 이름 아래로 내려온다.
const WIDE_ONLY = '@max-2xl/ledger:hidden';
const NARROW_ONLY = '@2xl/ledger:hidden';

export function LedgerLines({ lines }: { readonly lines: readonly LedgerLine[] }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const shown = open ? lines : lines.slice(0, FIRST_LINES);
  return (
    <>
      <Table id={id} className='text-body'>
        <TableHeader>
          <TableRow className='hover:bg-transparent'>
            <TableHead scope='col' className={cn(HEAD, WIDE_ONLY)}>
              개찰일
            </TableHead>
            <TableHead scope='col' className={HEAD}>
              기관 · 공고
            </TableHead>
            <TableHead scope='col' className={NUMBER_HEAD}>
              넣은 값
            </TableHead>
            <TableHead scope='col' className={NUMBER_HEAD}>
              낙찰 값
            </TableHead>
            <TableHead scope='col' className={HEAD}>
              결과
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((line) => (
            <TableRow key={line.key} className='border-line'>
              <TableCell className={cn(CELL, 'whitespace-nowrap tabular-nums', WIDE_ONLY)}>
                {line.opened}
              </TableCell>
              <TableCell
                className={cn(
                  CELL,
                  'w-full wrap-anywhere whitespace-normal @max-2xl/ledger:ps-3.5'
                )}
              >
                <span className='block'>{line.organization}</span>
                <span className='block text-label text-ink-3 @max-2xl/ledger:line-clamp-2'>
                  <span className={cn('whitespace-nowrap tabular-nums', NARROW_ONLY)}>
                    {line.opened} ·{' '}
                  </span>
                  {line.title}
                  {line.bidNo === null ? null : (
                    <span className='whitespace-nowrap tabular-nums'> · {line.bidNo}</span>
                  )}
                </span>
              </TableCell>
              <TableCell className={cn(CELL, 'text-right tabular-nums')}>{line.own}</TableCell>
              <TableCell className={cn(CELL, 'text-right tabular-nums')}>{line.winning}</TableCell>
              <TableCell className={cn(CELL, 'whitespace-nowrap')}>{line.result}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {lines.length > FIRST_LINES ? (
        <div className='border-t border-line p-2'>
          <Button
            variant='ghost'
            className='w-full text-ink-2'
            aria-expanded={open}
            aria-controls={id}
            onClick={() => setOpen((now) => !now)}
          >
            {open ? '접기' : `${lines.length - FIRST_LINES}건 더 보기`}
          </Button>
        </div>
      ) : null}
    </>
  );
}
