/**
 * @module 책임: 개찰 명단 표(개찰 순위·업체·기초금액 대비·금액·결과·낙찰과 차이)를 그린다. 하한 위 줄을 먼저 두고 하한선 줄 아래 `하한미달 N곳
 * 보기`로 하한미달 줄을 편다. 내 사업장 줄은 빼지 않고 줄 앞 모양과 `내 사업장` 표지를 단다.
 */
'use client';

import { useState } from 'react';

import { RowMark } from '@/entities/row-mark/components/row-mark';
import { cn } from '@/shared/lib/cn';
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

import type { RosterRowView, RosterView } from '../utils/post-view';

function Row({ row }: { readonly row: RosterRowView }) {
  return (
    <TableRow data-mine={row.mine || undefined} className={cn(row.mine && 'bg-press')}>
      <TableCell className='w-20 text-left'>
        <span className='inline-flex items-center gap-2'>
          <span className='inline-flex w-4'>
            {row.mark === null ? null : <RowMark kind={row.mark} />}
          </span>
          {row.rankText}
        </span>
      </TableCell>
      <TableCell className='max-w-60 text-left font-semibold text-ink-1'>
        <span className='flex min-w-0 items-center gap-2'>
          <span className='truncate'>{row.name}</span>
          {row.mine ? <Badge variant='kit'>내 사업장</Badge> : null}
        </span>
      </TableCell>
      <TableCell>{row.rateText}</TableCell>
      <TableCell className='max-md:hidden'>{row.amountText}</TableCell>
      <TableCell className={cn('text-left', row.resultText === '하한미달' && 'text-danger')}>
        {row.resultText}
      </TableCell>
      <TableCell className='max-md:hidden'>{row.gapText}</TableCell>
    </TableRow>
  );
}

export function RosterTable({ view }: { readonly view: RosterView }) {
  const [open, setOpen] = useState(false);
  return (
    <section
      aria-labelledby='roster-title'
      data-slot='roster-panel'
      className='grid gap-3 rounded-panel bg-panel px-panel py-5 shadow-panel'
    >
      <div className='flex flex-wrap items-baseline justify-between gap-3'>
        <h2 id='roster-title' className='text-label font-bold text-ink-1'>
          명단
        </h2>
        <span className='text-table text-ink-3'>{view.summaryText}</span>
      </div>
      <Table density='kit' data-slot='roster-table'>
        <TableCaption className='sr-only'>개찰 명단. 개찰 순위 순서예요.</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead className='text-left'>개찰 순위</TableHead>
            <TableHead className='text-left'>업체</TableHead>
            <TableHead>기초금액 대비</TableHead>
            <TableHead className='max-md:hidden'>금액</TableHead>
            <TableHead className='text-left'>결과</TableHead>
            <TableHead className='max-md:hidden'>낙찰과 차이</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {view.above.map((row) => (
            <Row key={row.key} row={row} />
          ))}
          {open ? (
            <>
              {/* 펼친 하한미달 줄이 하한선 위에 붙어 보이지 않게 표 안에 하한선 줄을 먼저 둔다. */}
              <TableRow data-slot='roster-floor-divider' className='hover:bg-transparent'>
                <TableCell
                  colSpan={6}
                  className='border-t border-danger text-left text-table font-semibold text-danger'
                >
                  {view.floorText === null ? '하한선 모름' : `하한선 ${view.floorText}`}
                </TableCell>
              </TableRow>
              {view.below.map((row) => (
                <Row key={row.key} row={row} />
              ))}
            </>
          ) : null}
        </TableBody>
      </Table>
      <div className='flex flex-wrap items-center justify-between gap-3 border-t border-danger pt-2'>
        <span className='text-table font-semibold text-danger'>
          {view.floorText === null ? '하한선 모름' : `하한선 ${view.floorText}`}
        </span>
        {view.below.length === 0 ? null : (
          <Button variant='chip' aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            {open ? '하한미달 접기' : `하한미달 ${formatCount(view.below.length, '곳')} 보기`}
          </Button>
        )}
      </div>
    </section>
  );
}
