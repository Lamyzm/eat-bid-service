/** @module 책임: 검색 화면의 고른 탭 하나(학교·지역·공고)의 결과 표를 그리고 줄마다 그 화면으로 가는 링크를 단다. */
import Link from 'next/link';

import { MarkedName } from '@/capabilities/head-search';
import { cn } from '@/shared/lib/cn';

import type { SearchTable } from '@/app/(workspace)/search/load-search-page';

const HEAD =
  'h-10 px-3.5 text-left text-label font-semibold text-ink-2 whitespace-nowrap first:ps-0 last:pe-0';
const CELL = 'h-12 px-3.5 text-body border-t border-line first:ps-0 last:pe-0';
const NUM = `${CELL} text-right tabular-nums`;
// 줄 머리글 이름은 본문 색 링크이고 검색어 자리만 칠한다(시안 1d). 이름 전체를 파랗게 하면 칠한 자리가 묻힌다.
const LINK = 'font-semibold text-foreground underline-offset-4 hover:underline';

const CAPTION: Record<SearchTable['kind'], string> = {
  organization: '찾은 학교, 마감 전 공고가 많은 순',
  area: '찾은 참가제한지역, 공고가 많은 순',
  auction: '찾은 공고, 최근 공고일 순'
};

export function ResultTable({
  table,
  query
}: {
  readonly table: SearchTable;
  readonly query: string;
}) {
  return (
    <div className='overflow-x-auto'>
      <table className='w-full table-fixed border-collapse'>
        <caption className='sr-only'>{CAPTION[table.kind]}</caption>
        {table.kind === 'organization' ? (
          <>
            <colgroup>
              <col />
              <col className='w-40' />
            </colgroup>
            <thead>
              <tr>
                <th scope='col' className={HEAD}>
                  학교
                </th>
                <th scope='col' className={cn(HEAD, 'text-right')}>
                  마감 전 공고
                </th>
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row) => (
                <tr key={row.key}>
                  <th scope='row' className={cn(CELL, 'truncate text-left font-normal')}>
                    <Link href={row.href} className={LINK}>
                      <MarkedName name={row.name} query={query} />
                    </Link>
                  </th>
                  <td className={NUM}>{row.open}</td>
                </tr>
              ))}
            </tbody>
          </>
        ) : table.kind === 'area' ? (
          <>
            <colgroup>
              <col />
              <col className='w-40' />
            </colgroup>
            <thead>
              <tr>
                <th scope='col' className={HEAD}>
                  참가제한지역
                </th>
                <th scope='col' className={cn(HEAD, 'text-right')}>
                  지난 12달 공고
                </th>
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row) => (
                <tr key={row.key}>
                  <th scope='row' className={cn(CELL, 'truncate text-left font-normal')}>
                    <Link href={row.href} className={LINK}>
                      <MarkedName name={row.name} query={query} />
                    </Link>
                  </th>
                  <td className={NUM}>{row.count}</td>
                </tr>
              ))}
            </tbody>
          </>
        ) : (
          <>
            <colgroup>
              <col className='w-52' />
              <col />
              <col className='w-36' />
            </colgroup>
            <thead>
              <tr>
                <th scope='col' className={HEAD}>
                  공고번호
                </th>
                <th scope='col' className={HEAD}>
                  학교와 공고
                </th>
                <th scope='col' className={cn(HEAD, 'text-right')}>
                  날짜
                </th>
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row) => (
                <tr key={row.key}>
                  <th scope='row' className={cn(CELL, 'text-left font-normal tabular-nums')}>
                    <Link href={row.href} className={LINK}>
                      {row.bidNo}
                    </Link>
                  </th>
                  <td className={cn(CELL, 'truncate')}>{row.name}</td>
                  <td className={NUM}>{row.day ?? '모름'}</td>
                </tr>
              ))}
            </tbody>
          </>
        )}
      </table>
    </div>
  );
}
