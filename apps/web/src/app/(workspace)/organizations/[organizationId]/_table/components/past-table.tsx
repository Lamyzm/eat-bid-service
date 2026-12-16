/**
 * @module 책임: 이 학교 지난 공고 표(줄 앞 모양·개찰·공고·기초금액·참여·낙찰 값·하한선·하한선과 차이·낙찰 업체·고른 사업장 값)를 그림과
 * 같은 조건의 줄로 그린다. 처음 20줄만 두고 `N건 모두 보기`로 편다. 좁은 표에서는 표 폭 질의로 덜 중요한 칸을 숨긴다.
 */
'use client';

import Link from 'next/link';
import { useState } from 'react';

import { RowMark } from '@/entities/row-mark/components/row-mark';
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/shared/ui/table';

import { usePickedBusiness } from '@/app/(workspace)/organizations/[organizationId]/_hooks/use-picked-business';
import type {
  PastRow,
  PastView,
  SchoolBusiness
} from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';
import { usePastConditions } from '@/app/(workspace)/organizations/[organizationId]/_past/hooks/use-past-conditions';
import { filterPast } from '@/app/(workspace)/organizations/[organizationId]/_past/utils/filter-past';

/** 첫 장의 줄 수다(screen-system §4 — 긴 목록은 20건 + 모두 보기). */
const FIRST_ROWS = 20;
/** 표 폭이 이보다 좁으면 기초금액·참여 칸을 숨긴다 — 1366 창의 큰 열(약 830)에서 공고 이름 칸이 읽히게 한다(시안과 같음). */
const WIDE_ONLY = '@max-4xl/table:hidden';
/** 표 폭이 이보다 좁으면 낙찰 업체 칸도 숨긴다. */
const FIRM_ONLY = '@max-3xl/table:hidden';
/** 하한선 칸은 하한선과 차이 칸이 같은 뜻을 말해 가장 먼저 숨긴다(표 폭 1024 아래). */
const FLOOR_ONLY = '@max-5xl/table:hidden';
/** 표 폭이 이보다 좁으면 개찰·하한선과 차이 칸도 숨기고 공고 칸 둘째 줄이 개찰일을 말한다. */
const MEDIUM_ONLY = '@max-lg/table:hidden';

const OUTCOME_TEXT = { failed: '유찰', unknown: '결과 모름' } as const;

function winning(row: PastRow): string {
  return row.outcome === 'awarded' ? (row.winningText ?? '–') : OUTCOME_TEXT[row.outcome];
}

function Row({ row, picked }: { readonly row: PastRow; readonly picked: SchoolBusiness | null }) {
  const own = picked === null ? undefined : row.own[picked.businessId];
  return (
    // 줄의 숫자를 공고 이름(첫 줄)에 맞춰 위에 둔다 — 가운데에 두면 숫자가 이름과 공고번호 사이에 떠서 어느 줄의 값인지 흐려진다.
    <TableRow className='[&>td]:align-top'>
      <TableCell className='w-7 pr-0 text-left'>
        {own?.mark === null || own?.mark === undefined ? null : <RowMark kind={own.mark} />}
      </TableCell>
      <TableCell className={cn('text-left font-semibold text-ink-1', MEDIUM_ONLY)}>
        {row.dateText}
      </TableCell>
      <TableCell className='text-left @lg/table:min-w-56'>
        <Link href={row.href} className='group grid min-w-0'>
          <span className='truncate font-semibold text-ink-1 group-hover:underline'>
            {row.title}
          </span>
          {/* 둘째 줄은 넓은 표에서 공고번호, 좁은 표에서는 숨긴 칸(개찰일·기초금액·참여·낙찰 업체)을 대신 말한다(시안 400). */}
          <span className='truncate text-ink-3 @max-4xl/table:hidden'>
            {row.bidNo ?? '공고번호 모름'}
          </span>
          <span className='truncate text-ink-3 @4xl/table:hidden'>
            <span className='@lg/table:hidden'>{row.dateText} 개찰 · </span>
            {row.baseText} · 참여 {row.biddersText}
            {row.winnerName === null ? '' : ` · ${row.winnerName}`}
          </span>
        </Link>
      </TableCell>
      <TableCell className={WIDE_ONLY}>{row.baseText}</TableCell>
      <TableCell className={WIDE_ONLY}>{row.biddersText}</TableCell>
      <TableCell className='font-semibold text-ink-1'>{winning(row)}</TableCell>
      <TableCell className={FLOOR_ONLY}>{row.floorText ?? '–'}</TableCell>
      <TableCell className={MEDIUM_ONLY}>{row.gapText ?? '–'}</TableCell>
      <TableCell className={cn('text-left', FIRM_ONLY)}>
        <span className='flex max-w-48 min-w-0 items-center gap-2'>
          <span className='truncate font-semibold text-ink-1'>{row.winnerName ?? '–'}</span>
          {row.winnerMine ? <Badge variant='kit'>내 사업장</Badge> : null}
        </span>
      </TableCell>
      {/* 사업장 값 칸은 왼쪽 정렬이다 — 오른쪽 끝에 두면 넓은 표에서 낙찰 업체 칸과 사이가 벌어져 어느 줄의 값인지 흐려진다. */}
      {picked === null ? null : (
        <TableCell className={cn('text-left', MEDIUM_ONLY, own?.below === true && 'text-danger')}>
          {own === undefined ? '' : (own.valueText ?? '–')}
        </TableCell>
      )}
    </TableRow>
  );
}

export function PastTable({
  view,
  businesses
}: {
  readonly view: PastView;
  readonly businesses: readonly SchoolBusiness[];
}) {
  const { conditions } = usePastConditions(view);
  const { picked } = usePickedBusiness(businesses);
  const [open, setOpen] = useState(false);
  const rows = filterPast(view, conditions);
  const shown = open ? rows : rows.slice(0, FIRST_ROWS);
  return (
    <section
      aria-labelledby='school-table-title'
      data-slot='school-table'
      className='grid min-w-0 grid-cols-1 content-start gap-3 rounded-panel bg-panel px-panel py-5 shadow-panel'
    >
      <div className='flex items-baseline justify-between gap-3'>
        <h2 id='school-table-title' className='text-label font-bold text-ink-1'>
          지난 공고 목록
        </h2>
        <span className='text-table text-ink-3'>{formatCount(rows.length)}</span>
      </div>
      {rows.length === 0 ? (
        <EmptyState title='조건에 맞는 공고가 없어요' />
      ) : (
        <>
          <Table density='kit' data-slot='school-past-table'>
            <TableCaption className='sr-only'>
              이 학교 지난 공고. 위 그림과 같은 조건이에요.
            </TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead className='w-7 pr-0 text-left'>
                  <span className='sr-only'>{picked?.name ?? '내 사업장'} 결과</span>
                </TableHead>
                <TableHead className={cn('text-left', MEDIUM_ONLY)}>개찰</TableHead>
                <TableHead className='text-left'>공고</TableHead>
                <TableHead className={WIDE_ONLY}>기초금액</TableHead>
                <TableHead className={WIDE_ONLY}>참여</TableHead>
                <TableHead>낙찰 값</TableHead>
                <TableHead className={FLOOR_ONLY}>하한선</TableHead>
                <TableHead className={MEDIUM_ONLY}>하한선과 차이</TableHead>
                <TableHead className={cn('text-left', FIRM_ONLY)}>낙찰 업체</TableHead>
                {picked === null ? null : (
                  <TableHead className={cn('w-24 max-w-24 text-left', MEDIUM_ONLY)}>
                    {/* 긴 사업장 이름은 잘리므로 전체 이름을 팁으로 둔다. */}
                    <span className='block truncate' title={picked.name}>
                      {picked.name}
                    </span>
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((row) => (
                <Row key={row.auctionId} row={row} picked={picked} />
              ))}
            </TableBody>
          </Table>
          {rows.length > FIRST_ROWS ? (
            <Button
              variant='chip'
              className='w-fit'
              aria-expanded={open}
              onClick={() => setOpen((value) => !value)}
            >
              {open ? '접기' : `${formatCount(rows.length)} 모두 보기`}
            </Button>
          ) : null}
        </>
      )}
    </section>
  );
}
