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
import { Icons } from '@/shared/ui/icons';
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
      <TableCell className='w-20 text-left max-md:w-14'>
        <span className='inline-flex items-center gap-2'>
          <span className='inline-flex w-4'>
            {row.mark === null ? null : <RowMark kind={row.mark} />}
          </span>
          {row.rankText}
        </span>
      </TableCell>
      {/* 좁은 폭에서는 답 칸(기초금액 대비)이 밀려나지 않게 이름 칸을 줄이고 `내 사업장` 표지를 이름 아래로 내린다. */}
      <TableCell className='max-w-60 text-left font-semibold text-ink-1 max-md:max-w-28'>
        <span className='flex min-w-0 items-center gap-2 max-md:flex-col max-md:items-start max-md:gap-1'>
          <span className='max-w-full truncate' title={row.name}>
            {row.name}
          </span>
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
        <TableCaption className='sr-only'>개찰 명단. 개찰 순위대로예요.</TableCaption>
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
      {/* 하한선은 한 번만 긋는다 — 펼치면 표 안 하한선 줄이 맡고, 여기에는 접는 단추만 남긴다. 두 번 그으면 펼친 하한미달 줄이
          아래 하한선 기준으로 하한 위처럼 읽힌다. */}
      <div
        className={cn(
          'flex flex-wrap items-center justify-between gap-3',
          !open && 'border-t border-danger pt-2'
        )}
      >
        {open ? null : (
          <span className='text-table font-semibold text-danger'>
            {view.floorText === null ? '하한선 모름' : `하한선 ${view.floorText}`}
          </span>
        )}
        {view.below.length === 0 ? null : (
          <Button
            variant='chip-brand'
            className='ml-auto gap-1'
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? '하한미달 접기' : `하한미달 ${formatCount(view.below.length, '곳')} 보기`}
            <Icons.chevronDown
              aria-hidden
              className={cn('size-3.5 transition-transform', open && 'rotate-180')}
            />
          </Button>
        )}
      </div>
    </section>
  );
}
