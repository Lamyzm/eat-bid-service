/**
 * @module 책임: 업체 찾기 결과 표 — 묶음 머리(이름 같은 업체 N곳)와 업체 줄(실명 링크·자주 넣은 학교·지난 1년 넣은 공고·낙찰·마지막 투찰) — 와
 * 다음 100곳 링크를 그린다. 좁은 폭에서는 학교·낙찰 칸을 접는다.
 */
import Link from 'next/link';

import { cn } from '@/shared/lib/cn';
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

import type { FirmResultsView } from '../utils/present-firm-results';

const MEDIUM_ONLY = 'hidden md:table-cell';

export function FirmResultsTable({ results }: { readonly results: FirmResultsView }) {
  return (
    <section
      aria-labelledby='firm-results-title'
      data-slot='firm-results'
      className='grid min-w-0 grid-cols-1 content-start gap-3 rounded-panel bg-panel px-panel py-5 shadow-panel'
    >
      <h2 id='firm-results-title' className='sr-only'>
        찾은 업체 목록
      </h2>
      <Table density='kit' data-slot='firm-results-table'>
        <TableCaption className='sr-only'>
          넣은 공고와 낙찰은 지난 1년 수예요. 업체 이름을 누르면 그 업체 화면으로 가요.
        </TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead className='text-left'>업체</TableHead>
            <TableHead className={cn('text-left', MEDIUM_ONLY)}>자주 넣은 학교</TableHead>
            <TableHead>넣은 공고</TableHead>
            <TableHead className={MEDIUM_ONLY}>낙찰</TableHead>
            <TableHead>마지막 투찰</TableHead>
          </TableRow>
        </TableHeader>
        {results.groups.map((group) => (
          <TableBody key={group.key} data-group={group.key}>
            {group.title === null ? null : (
              <TableRow variant='group'>
                <TableHead scope='rowgroup' colSpan={5}>
                  {group.title}
                </TableHead>
              </TableRow>
            )}
            {group.rows.map((row) => (
              <TableRow key={row.key} data-firm-row=''>
                <TableCell className='max-w-0 text-left md:max-w-none'>
                  {/* 이름 링크는 검정 굵게다 — 줄마다 파랑이 늘면 eatbid 값 파랑이 묻힌다(core9 결정 5). */}
                  <Link
                    href={row.href}
                    className='block truncate font-bold text-ink-1 underline-offset-4 hover:underline focus-visible:underline'
                  >
                    {row.name}
                  </Link>
                </TableCell>
                <TableCell className={cn('text-left text-ink-2', MEDIUM_ONLY)}>
                  {row.school ?? '–'}
                </TableCell>
                <TableCell className='tabular-nums'>{row.auctionText}</TableCell>
                <TableCell className={cn('tabular-nums', MEDIUM_ONLY)}>{row.wonText}</TableCell>
                <TableCell className='tabular-nums'>{row.lastBidText}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        ))}
      </Table>
      {results.nextHref === null ? null : (
        <Link
          href={results.nextHref}
          className={cn(buttonVariants({ variant: 'chip', size: 'chip' }), 'w-fit')}
        >
          다음 100곳 보기
        </Link>
      )}
    </section>
  );
}
