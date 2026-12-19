/**
 * @module 책임: 이 학교 지난 낙찰 표를 그림과 같은 줄로 그린다. 줄에는 개찰·낙찰 업체·하한선과 차이만 두고, 기초금액·하한선·낙찰 값·참여는
 * 줄을 눌러 펼칠 때 그 아래에 이름표와 함께 연다. 처음에는 여섯 줄만 두고 `N건 모두 보기`로 편다(개찰 뒤 줄인 판은 펴지 않는다). 고른
 * 사업장이 있으면 첫 칸에 그 사업장의 줄 앞 모양을 단다.
 */
'use client';

import { useId, useState } from 'react';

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

import type { PastRow } from '../utils/past-view';

const FIRST_ROWS = 6;
// 사장님 제보(2026-12-19, #1149): core9의 여덟 칸 표는 한 줄에 숫자 다섯이 같은 굵기로 서서 빽빽했다. 줄에는 이름(날짜·업체) 다음 숫자
// 하나만 두고 근거는 누를 때 여는 화면 글 규칙(apps/web AGENTS "화면 글")에 맞춰, 줄을 두 줄 목록 높이(52)로 넓히고 칸 사이를 16씩 둔다.
const CELL = 'h-row-2 px-4 text-label';
const MARK_CELL = 'w-24 text-left';

interface Picked {
  readonly businessId: string;
  readonly name: string;
}

function PastLine({
  row,
  picked,
  showFloor,
  thisText
}: {
  readonly row: PastRow;
  readonly picked: Picked | null;
  readonly showFloor: boolean;
  readonly thisText: string;
}) {
  const [open, setOpen] = useState(false);
  const detailId = useId();
  const mark = picked === null ? undefined : row.marks[picked.businessId];
  const columns = picked === null ? 4 : 5;
  // 펼친 줄과 그 근거 줄은 한 덩이로 읽히게 사이 선을 지운다.
  const cell = cn(CELL, open && 'border-b-transparent');
  const facts = [
    { label: '기초금액', value: row.baseText },
    ...(showFloor ? [{ label: '하한선', value: row.floorText }] : []),
    { label: '낙찰 값', value: row.winningText },
    { label: '참여', value: row.bidderText }
  ];
  return (
    <>
      {/* 줄 전체가 누르는 자리다. 표 줄(tr)에 누름을 달면 키보드로 닿지 않으므로 끝 칸 단추가 줄 위로 덮어 받는다. */}
      <TableRow className='relative' data-open={open}>
        {picked === null ? null : (
          <TableCell className={cn(cell, MARK_CELL)}>
            {mark === undefined ? null : <RowMark kind={mark} />}
          </TableCell>
        )}
        <TableCell className={cn(cell, 'w-40 text-left font-semibold text-ink-1')}>
          {row.dateText}
          {row.isThis ? (
            <Badge variant='kit' className='ml-2'>
              {thisText}
            </Badge>
          ) : null}
        </TableCell>
        <TableCell className={cn(cell, 'max-w-0 text-left text-ink-2')}>
          <span className='flex min-w-0 items-center gap-2'>
            <span className='truncate'>{row.winnerMine ?? row.winnerName ?? '–'}</span>
            {row.winnerMine === null ? null : <Badge variant='kit'>내 사업장</Badge>}
          </span>
        </TableCell>
        <TableCell
          className={cn(
            CELL,
            'font-bold',
            row.gapPp.startsWith('-') ? 'text-danger' : 'text-ink-1'
          )}
        >
          {row.gapText}
        </TableCell>
        <TableCell className={cn(cell, 'w-12 pl-0 text-ink-3')}>
          <button
            type='button'
            aria-expanded={open}
            aria-controls={detailId}
            aria-label={`${row.dateText} 낙찰 자세히`}
            onClick={() => setOpen((value) => !value)}
            className='inline-flex cursor-pointer items-center justify-center rounded-control after:absolute after:inset-0 after:content-[""] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand'
          >
            <Icons.chevronDown
              aria-hidden
              className={cn('size-4 transition-transform', open && 'rotate-180')}
            />
          </button>
        </TableCell>
      </TableRow>
      <TableRow id={detailId} hidden={!open} data-slot='past-awards-detail'>
        <TableCell
          colSpan={columns}
          className='h-auto bg-press/50 px-4 pt-2 pb-4 text-left group-hover/row:bg-press/50'
        >
          <dl className='flex flex-wrap gap-x-10 gap-y-2'>
            {facts.map((fact) => (
              <div key={fact.label} className='grid gap-0.5'>
                <dt className='text-table font-normal text-ink-3'>{fact.label}</dt>
                <dd className='text-label font-semibold text-ink-1'>{fact.value}</dd>
              </div>
            ))}
          </dl>
        </TableCell>
      </TableRow>
    </>
  );
}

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
  readonly picked: Picked | null;
  /** 펼친 줄에 하한선을 보일지다. 개찰 뒤 판은 그림이 하한선을 0으로 두어 뺀다. */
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
              <TableHead className={cn('px-4', MARK_CELL)}>
                <span className='block truncate'>{picked.name}</span>
              </TableHead>
            )}
            <TableHead className='px-4 text-left'>개찰</TableHead>
            <TableHead className='px-4 text-left'>낙찰 업체</TableHead>
            <TableHead className='px-4'>하한선과 차이</TableHead>
            <TableHead className='w-12 pl-0'>
              <span className='sr-only'>자세히</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((row) => (
            <PastLine
              key={row.auctionId}
              row={row}
              picked={picked}
              showFloor={showFloor}
              thisText={thisText}
            />
          ))}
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
