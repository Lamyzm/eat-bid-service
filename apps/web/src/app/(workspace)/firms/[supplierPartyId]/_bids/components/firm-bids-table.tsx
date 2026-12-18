/**
 * @module 책임: 이 업체가 넣은 공고 표 판 — `전체 / 낙찰만` 탭, 오른쪽 열에서 고른 학교 거르기와 `해제`, 처음 20줄과 `N건 모두 보기`, 줄마다 개찰일·학교(공고 상세 링크)·이 업체 값·결과·
 * 낙찰과 차이·낙찰 값·하한선·낙찰 업체·참여 — 를 그린다. 좁은 폭에서는 견줌 칸을 접는다.
 */
'use client';

import Link from 'next/link';
import { useState } from 'react';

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
import { Tabs, TabsList, TabsTrigger } from '@/shared/ui/tabs';

import type {
  FirmBidRowView,
  FirmBidsView
} from '@/app/(workspace)/firms/[supplierPartyId]/_utils/firm-view';
import { useSchoolFilter } from '../hooks/use-school-filter';

/** 처음 보이는 줄 수다(#938 인수 기준 "처음 줄 수를 줄이고 모두 보기"). */
const FIRST_ROWS = 20;
const MEDIUM_ONLY = 'hidden md:table-cell';
const WIDE_ONLY = 'hidden xl:table-cell';

type Filter = 'all' | 'awarded';

const RESULT_TONE = {
  awarded: 'font-bold text-ink-1',
  below: 'text-danger',
  plain: 'text-ink-2'
} as const;

function Row({ row }: { readonly row: FirmBidRowView }) {
  return (
    <TableRow data-firm-bid=''>
      <TableCell className={cn('text-left text-ink-3 tabular-nums', MEDIUM_ONLY)}>
        {row.dateText}
      </TableCell>
      <TableCell className='min-w-24 text-left whitespace-normal md:whitespace-nowrap'>
        <Link
          href={row.href}
          className='block font-semibold text-ink-1 underline-offset-4 hover:underline focus-visible:underline'
        >
          {row.school}
        </Link>
        <span className='block text-table text-ink-3 tabular-nums md:hidden'>{row.dateText}</span>
      </TableCell>
      <TableCell className='tabular-nums'>{row.valueText}</TableCell>
      <TableCell
        className={cn('whitespace-normal md:whitespace-nowrap', RESULT_TONE[row.resultTone])}
      >
        {row.resultText}
      </TableCell>
      <TableCell className={cn('tabular-nums', MEDIUM_ONLY)}>{row.gapText}</TableCell>
      <TableCell className={cn('tabular-nums', MEDIUM_ONLY)}>{row.awardedText}</TableCell>
      <TableCell className={cn('tabular-nums', WIDE_ONLY)}>{row.floorText}</TableCell>
      <TableCell className={cn('text-left', WIDE_ONLY)}>
        {row.winner === null ? (
          <span className='text-ink-3'>–</span>
        ) : (
          <span className='flex min-w-0 items-center gap-1.5'>
            <span className='truncate text-ink-2'>{row.winner.name}</span>
            {row.winner.mine ? <Badge variant='kit'>내 사업장</Badge> : null}
          </span>
        )}
      </TableCell>
      <TableCell className={cn('tabular-nums', WIDE_ONLY)}>{row.participantsText}</TableCell>
    </TableRow>
  );
}

export function FirmBidsTable({ view }: { readonly view: FirmBidsView }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState(false);
  const [school, setSchool] = useSchoolFilter();
  // 주소의 학교가 이 범위 줄에 없으면(손으로 고친 주소·범위를 바꾼 뒤) 거르지 않는다 — 빈 표로 이유 없이 비우지 않는다.
  const schoolName = view.rows.find((row) => row.organizationId === school)?.school ?? null;
  const inSchool =
    schoolName === null ? view.rows : view.rows.filter((row) => row.organizationId === school);
  const awardedCount = inSchool.filter((row) => row.awarded).length;
  const rows = filter === 'awarded' ? inSchool.filter((row) => row.awarded) : inSchool;
  const shown = open ? rows : rows.slice(0, FIRST_ROWS);
  return (
    <section
      aria-labelledby='firm-bids-title'
      data-slot='firm-bids'
      // `표에서 보기`가 이 판으로 내린다. 위에 붙은 머리가 제목을 가리지 않게 머리 높이만큼 띄운다.
      className='scroll-mt-[calc(var(--workspace-header-height)+1rem)] grid min-w-0 grid-cols-1 content-start gap-3 rounded-panel bg-panel px-panel py-5 shadow-panel'
    >
      <div className='flex items-baseline justify-between gap-3'>
        <h2
          id='firm-bids-title'
          tabIndex={-1}
          className='text-label font-bold text-ink-1 outline-none'
        >
          넣은 공고
        </h2>
        <span className='text-table text-ink-3'>{formatCount(view.totalCount)}</span>
      </div>
      <Tabs
        value={filter}
        onValueChange={(value) => {
          setFilter(value as Filter);
          setOpen(false);
        }}
      >
        <TabsList variant='sm' aria-label='넣은 공고 거르기'>
          <TabsTrigger value='all'>전체</TabsTrigger>
          <TabsTrigger value='awarded'>낙찰만 {formatCount(awardedCount)}</TabsTrigger>
        </TabsList>
      </Tabs>
      {schoolName === null ? null : (
        <div data-slot='firm-bids-school' className='flex flex-wrap items-center gap-2 text-table'>
          <span className='rounded-chip bg-brand-weak px-2.5 py-1 font-semibold text-brand-strong'>
            <span className='sr-only'>거른 학교 </span>
            {schoolName}
          </span>
          <button
            type='button'
            aria-label='학교 거르기 해제'
            onClick={() => {
              void setSchool(null);
              setOpen(false);
              // 누른 단추가 사라지므로 초점을 표 제목으로 돌린다.
              document.getElementById('firm-bids-title')?.focus();
            }}
            className='rounded-chip font-semibold text-ink-2 underline-offset-4 hover:text-ink-1 hover:underline focus-visible:underline'
          >
            해제
          </button>
        </div>
      )}
      {rows.length === 0 ? (
        <p className='py-2 text-table text-ink-3'>
          {filter === 'awarded'
            ? schoolName === null
              ? '이 범위에서 낙찰한 공고가 없어요'
              : '이 학교에서 낙찰한 공고가 없어요'
            : '이 범위에 넣은 공고가 없어요'}
        </p>
      ) : (
        <>
          <Table density='kit' data-slot='firm-bids-table'>
            <TableCaption className='sr-only'>
              이 업체가 넣은 공고. 값은 기초금액 대비 %예요. 학교 이름을 누르면 그 공고 화면으로
              가요.
            </TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead className={cn('text-left', MEDIUM_ONLY)}>개찰</TableHead>
                <TableHead className='text-left'>학교</TableHead>
                <TableHead>이 업체 값</TableHead>
                <TableHead>결과</TableHead>
                <TableHead className={MEDIUM_ONLY}>낙찰과 차이</TableHead>
                <TableHead className={MEDIUM_ONLY}>낙찰 값</TableHead>
                <TableHead className={WIDE_ONLY}>하한선</TableHead>
                <TableHead className={cn('text-left', WIDE_ONLY)}>낙찰 업체</TableHead>
                <TableHead className={WIDE_ONLY}>참여</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((row) => (
                <Row key={row.key} row={row} />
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
      {view.truncatedNote === null ? null : (
        <p className='text-table text-ink-3'>{view.truncatedNote}</p>
      )}
    </section>
  );
}
