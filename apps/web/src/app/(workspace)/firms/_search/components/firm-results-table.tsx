/**
 * @module 책임: 업체 찾기 결과 표 — 묶음 머리(이름 같은 업체 N곳 / 그 밖의 업체 N곳)와 업체 줄(실명 링크·주로 낸 지역·자주 넣은 학교·지난 1년
 * 넣은 공고·낙찰·마지막 투찰) — 와 다음 100곳 링크를 그린다(시안 core9 firm-search). 좁은 폭에서는 학교·낙찰 칸을 접고 지역을 이름 아래에 둔다.
 */
import Link from 'next/link';

import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { buttonVariants } from '@/shared/ui/button';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/shared/ui/table';

import type { FirmSearchRoute } from '@/routing/firm';

import { AREA_UNKNOWN, type FirmResultRowView } from '../utils/present-firm-results';

const MEDIUM_ONLY = 'hidden md:table-cell';
const COLUMNS = 6;

function Row({ row }: { readonly row: FirmResultRowView }) {
  const unknownArea = row.areaGroup === AREA_UNKNOWN;
  return (
    <TableRow data-firm-row=''>
      <TableCell className='max-w-0 text-left md:max-w-none'>
        {/* 이름 링크는 검정 굵게다 — 줄마다 파랑이 늘면 eatbid 값 파랑이 묻힌다(core9 결정 5). */}
        <Link
          href={row.href}
          className='block truncate font-bold text-ink-1 underline-offset-4 hover:underline focus-visible:underline'
        >
          {row.name}
        </Link>
        <span className={cn('block truncate md:hidden', unknownArea ? 'text-ink-3' : 'text-ink-2')}>
          {row.areaText}
        </span>
      </TableCell>
      <TableCell
        className={cn('text-left', MEDIUM_ONLY, unknownArea ? 'text-ink-3' : 'text-ink-2')}
      >
        {row.areaText}
      </TableCell>
      <TableCell
        className={cn('text-left', MEDIUM_ONLY, row.school === null ? 'text-ink-3' : 'text-ink-2')}
      >
        {/* 학교가 없으면 지난 1년 넣은 공고가 없는 것이라 '모름'이 아니다. */}
        {row.school ?? '–'}
      </TableCell>
      <TableCell className='tabular-nums'>{row.auctionText}</TableCell>
      <TableCell className={cn('tabular-nums', MEDIUM_ONLY)}>{row.wonText}</TableCell>
      <TableCell className='tabular-nums'>{row.lastBidText}</TableCell>
    </TableRow>
  );
}

function Group({
  title,
  rows
}: {
  readonly title: string | null;
  readonly rows: readonly FirmResultRowView[];
}) {
  return (
    <TableBody>
      {title === null ? null : (
        <TableRow variant='group'>
          <TableHead scope='rowgroup' colSpan={COLUMNS}>
            {title}
          </TableHead>
        </TableRow>
      )}
      {rows.map((row) => (
        <Row key={row.key} row={row} />
      ))}
    </TableBody>
  );
}

export function FirmResultsTable({
  rows,
  sameNameCount,
  othersCount,
  nextHref
}: {
  readonly rows: readonly FirmResultRowView[];
  /** 이름 같은 업체 전체 수다(쪽과 무관). 조건을 걸었으면 null이라 보이는 줄을 센다. */
  readonly sameNameCount: number | null;
  readonly othersCount: number | null;
  readonly nextHref: FirmSearchRoute | null;
}) {
  const same = rows.filter((row) => row.sameName);
  const others = rows.filter((row) => !row.sameName);
  return (
    <div className='grid min-w-0 grid-cols-1 content-start gap-3'>
      <h2 id='firm-results-title' className='sr-only'>
        찾은 업체 목록
      </h2>
      {rows.length === 0 ? (
        <p className='px-2 py-6 text-center text-table text-ink-3'>이 조건에 맞는 업체가 없어요</p>
      ) : (
        <Table density='kit' data-slot='firm-results-table'>
          <TableCaption className='sr-only'>
            넣은 공고와 낙찰은 최근 12달 수예요. 업체 이름을 누르면 그 업체 화면으로 가요.
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead className='text-left'>업체</TableHead>
              <TableHead className={cn('text-left', MEDIUM_ONLY)}>주로 낸 지역</TableHead>
              <TableHead className={cn('text-left', MEDIUM_ONLY)}>자주 넣은 학교</TableHead>
              <TableHead>넣은 공고</TableHead>
              <TableHead className={MEDIUM_ONLY}>낙찰</TableHead>
              <TableHead>마지막 투찰</TableHead>
            </TableRow>
          </TableHeader>
          {same.length === 0 ? null : (
            <Group
              title={`이름 같은 업체 ${formatCount(sameNameCount ?? same.length, '곳')}`}
              rows={same}
            />
          )}
          {others.length === 0 ? null : (
            <Group
              title={
                same.length === 0
                  ? null
                  : `그 밖의 업체 ${formatCount(othersCount ?? others.length, '곳')}`
              }
              rows={others}
            />
          )}
        </Table>
      )}
      {nextHref === null ? null : (
        <Link
          href={nextHref}
          className={cn(buttonVariants({ variant: 'chip', size: 'chip' }), 'w-fit')}
        >
          100곳 더 보기
        </Link>
      )}
    </div>
  );
}
