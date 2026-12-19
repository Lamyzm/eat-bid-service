/**
 * @module 책임: 이 학교 지난 낙찰 표를 그림과 같은 줄로 그린다. 좁은 표의 줄에는 개찰·낙찰 업체·하한선과 차이만 두고, 기초금액·하한선·낙찰 값·참여는
 * 줄을 눌러 펼칠 때 그 아래에 이름표와 함께 연다(넓은 표는 근거 칸을 줄에 편다). 처음에는 여섯 줄만 두고 `N건 모두 보기`로 편다(개찰 뒤 줄인 판은 펴지 않는다). 고른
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
  TableCellSub,
  TableHead,
  TableHeader,
  TableRow
} from '@/shared/ui/table';

import type { PastRow } from '../utils/past-view';

const FIRST_ROWS = 6;
// 사장님 제보(2026-12-19, #1149): core9의 여덟 칸 표는 한 줄에 숫자 다섯이 같은 굵기로 서서 빽빽했다. 줄에는 이름(날짜·업체) 다음 숫자
// 하나만 두고 근거는 누를 때 여는 화면 글 규칙(apps/web AGENTS "화면 글")에 맞춰, 줄을 두 줄 목록 높이(52)로 넓히고 칸 사이를 16씩 둔다.
// 좁은 표(512 미만)는 칸 사이를 8로 줄여 펼침 단추가 판 밖으로 밀리지 않게 한다.
const PAD = 'px-2 @lg/table:px-4';
const CELL = `h-row-2 text-label ${PAD}`;
const MARK_CELL = 'w-16 text-left @lg/table:w-24';
// 표가 1024 이상으로 넓으면 근거 칸을 줄에 그대로 편다. 넷만 두면 업체 이름과 숫자 사이가 1000 가까이 비어 줄을 따라 읽기 어렵고(1920 판
// 1464), 그 폭에서는 칸을 다 펴도 빽빽하지 않다. 넓은 표에서는 펼침 단추와 근거 줄이 사라진다.
const WIDE_ONLY = 'hidden @5xl/table:table-cell';
const NARROW_ONLY = '@5xl/table:hidden';
const NAME_COLUMN = 'hidden @lg/table:table-cell';

interface Picked {
  readonly businessId: string;
  readonly name: string;
}

interface Fact {
  readonly label: string;
  readonly value: string;
}

/** 줄 근거 칸이다. 좁은 표는 펼친 줄에, 넓은 표는 줄 칸에 같은 차례로 놓는다. */
function pastFacts(row: PastRow, showFloor: boolean): readonly Fact[] {
  return [
    { label: '기초금액', value: row.baseText },
    ...(showFloor ? [{ label: '하한선', value: row.floorText }] : []),
    { label: '낙찰 값', value: row.winningText },
    { label: '참여', value: row.bidderText }
  ];
}

/** 머리 줄 근거 칸 이름이다. 줄의 `pastFacts`와 같은 차례다. */
function pastFactLabels(showFloor: boolean): readonly string[] {
  return ['기초금액', ...(showFloor ? ['하한선'] : []), '낙찰 값', '참여'];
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
  const facts = pastFacts(row, showFloor);
  const winnerName = row.winnerMine ?? row.winnerName;
  const winner = winnerName ?? '–';
  // 같은 날 공고가 둘이면 날짜만으로는 단추를 가를 수 없어 업체 이름까지 붙인다.
  const toggleLabel = [row.dateText, winnerName, '낙찰 자세히 보기'].filter(Boolean).join(' ');
  // 근거 줄은 좁은 표에서만 보이므로 좁은 표의 칸 수(앞 모양·개찰·업체·차이·단추)만큼 잇는다.
  const columns = picked === null ? 4 : 5;
  // 펼친 줄과 그 근거 줄은 한 덩이로 읽히게 사이 선을 지운다. 넓은 표에서는 근거 줄이 없으니 선을 되살린다.
  const cell = cn(CELL, open && 'border-b-transparent @5xl/table:border-b-line');
  return (
    <>
      {/* 줄 전체가 누르는 자리다. 표 줄(tr)에 누름을 달면 키보드로 닿지 않으므로 끝 칸 단추가 줄 위로 덮어 받는다. */}
      <TableRow className='relative' data-open={open}>
        {picked === null ? null : (
          <TableCell className={cn(cell, MARK_CELL)}>
            {mark === undefined ? null : <RowMark kind={mark} />}
          </TableCell>
        )}
        <TableCell className={cn(cell, 'text-left font-semibold text-ink-1 @lg/table:w-40')}>
          {row.dateText}
          {row.isThis ? (
            <Badge variant='kit' className='ml-2'>
              {thisText}
            </Badge>
          ) : null}
          {/* 좁은 표(512 미만)는 업체 열을 숨기고 이름을 첫 칸 둘째 줄에 둔다(09 §9.1 규칙 7) — 열로 두면 이름이 세 글자에서 잘렸다. */}
          <TableCellSub className='@lg/table:hidden'>
            {winner}
            {row.winnerMine === null ? null : (
              <Badge variant='kit' className='ml-2'>
                내 사업장
              </Badge>
            )}
          </TableCellSub>
        </TableCell>
        <TableCell className={cn(cell, NAME_COLUMN, 'max-w-0 text-left text-ink-2')}>
          <span className='flex min-w-0 items-center gap-2'>
            <span className='truncate'>{winner}</span>
            {row.winnerMine === null ? null : <Badge variant='kit'>내 사업장</Badge>}
          </span>
        </TableCell>
        {facts.map((fact) => (
          <TableCell key={fact.label} className={cn(cell, WIDE_ONLY)}>
            {fact.value}
          </TableCell>
        ))}
        <TableCell
          className={cn(
            cell,
            'font-bold',
            row.gapPp.startsWith('-') ? 'text-danger' : 'text-ink-1'
          )}
        >
          {row.gapText}
        </TableCell>
        <TableCell className={cn(cell, 'w-10 pl-0 text-ink-3 @lg/table:pl-0', NARROW_ONLY)}>
          <button
            type='button'
            aria-expanded={open}
            aria-controls={detailId}
            aria-label={toggleLabel}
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
      <TableRow id={detailId} hidden={!open} data-slot='past-awards-detail' className={NARROW_ONLY}>
        <TableCell
          colSpan={columns}
          className={cn('h-auto bg-press/50 pt-2 pb-4 text-left group-hover/row:bg-press/50', PAD)}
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
              <TableHead className={cn(PAD, MARK_CELL)}>
                <span className='block max-w-12 truncate @lg/table:max-w-none'>{picked.name}</span>
              </TableHead>
            )}
            <TableHead className={cn(PAD, 'text-left')}>개찰</TableHead>
            <TableHead className={cn(PAD, NAME_COLUMN, 'text-left')}>낙찰 업체</TableHead>
            {pastFactLabels(showFloor).map((label) => (
              <TableHead key={label} className={cn(PAD, WIDE_ONLY)}>
                {label}
              </TableHead>
            ))}
            <TableHead className={PAD}>하한선과 차이</TableHead>
            <TableHead className={cn('w-10 pl-0 @lg/table:pl-0', NARROW_ONLY)}>
              <span className='sr-only'>자세히 보기</span>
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
