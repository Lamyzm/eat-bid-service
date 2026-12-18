/**
 * @module 책임: 내 지역 레일을 그린다 — 좁은 창에서는 묶음 머리 + 두 줄 지역 링크 목록, 넓은 창(레일이 지역 표로 넓어지는 폭)에서는 같은
 * 숫자를 열로 편 지역 표. 지역을 누르면 주소(`?r=`)가 바뀌어 오른쪽 판을 서버가 다시 읽는다.
 */
import Link from 'next/link';
import { Fragment } from 'react';

import { AreaFigure } from '@/entities/area-figure/components/area-figure';
import type { AnalysisPeriod } from '@/shared/lib/analysis-search';
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { Card } from '@/shared/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { buildAnalysisRoute } from '@/routing/analysis';
import { MINE_FLOOR_PERCENT } from '../utils/mine-floor';
import type { AreaListView, AreaRowView } from '../utils/present-area-list';

interface AreaRailProps {
  readonly list: AreaListView;
  readonly period: AnalysisPeriod;
  readonly periodLabel: string;
  readonly businessId: string | null;
}

function secondLine(row: AreaRowView): string {
  if (row.businessCount !== null && row.openCount !== null)
    return `사업장 ${formatCount(row.businessCount, '곳')} · 열린 공고 ${formatCount(row.openCount)}`;
  return `낙찰 공고 ${formatCount(row.auctionCount)}`;
}

/** 줄 오른쪽 아래 글이다. 하한율 90% 공고 수가 있으면 `90% 공고 N건`(core9), 없으면 내 지역 줄만 `공고 N건`이다. */
function countLine(row: AreaRowView): string | null {
  if (row.floorCount !== null) return `${MINE_FLOOR_PERCENT} 공고 ${formatCount(row.floorCount)}`;
  return row.businessCount === null ? null : `공고 ${formatCount(row.auctionCount)}`;
}

export function AreaRail({ list, period, periodLabel, businessId }: AreaRailProps) {
  const href = (row: AreaRowView) => buildAnalysisRoute({ areaId: row.id, period, businessId });
  return (
    <Card variant='kit' className='mine-rail p-2'>
      <div className='flex items-baseline justify-between gap-2 px-3 pt-2 pb-1'>
        <h2 id='area-rail-title' className='text-label font-bold text-ink-1'>
          참가제한지역
        </h2>
        <span className='text-table font-medium text-ink-3'>
          {formatCount(list.total, '곳')} · {periodLabel}
        </span>
      </div>

      {/* 좁은 레일: 묶음마다 두 줄 링크. 지금 고른 지역은 aria-current로 낭독기에 말한다. */}
      <div className='mine-rail-list'>
        {list.groups.map((group) => (
          <section key={group.key} aria-label={group.heading}>
            <h3 className='flex min-h-8 items-center px-3 text-table font-medium text-ink-3'>
              {group.heading} {group.rows.length}
            </h3>
            <ul>
              {group.rows.map((row) => (
                <li key={row.id} className='border-t border-line first:border-t-0'>
                  <Link
                    href={href(row)}
                    scroll={false}
                    aria-current={row.current ? 'true' : undefined}
                    className='grid min-h-13 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-row px-3 py-1.5 outline-none hover:bg-press focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand aria-[current=true]:bg-brand-weak'
                  >
                    <span
                      className={cn(
                        'truncate text-table font-semibold',
                        row.current ? 'text-brand-strong' : 'text-ink-1'
                      )}
                    >
                      {row.name}
                    </span>
                    <span className='text-end text-table font-medium whitespace-nowrap text-ink-1 tabular-nums'>
                      <span className='sr-only'>낙찰 값 가운데 </span>
                      <AreaFigure figure={row.median} />
                    </span>
                    <span className='truncate text-table text-ink-3'>{secondLine(row)}</span>
                    <span className='text-end text-table whitespace-nowrap text-ink-3 tabular-nums'>
                      {countLine(row)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {/* 넓은 레일: 같은 숫자를 열로 편 지역 표(screen-system §4 심화 분석 A안). 줄 머리 칸이 그 지역 판으로 가는 링크다. */}
      <div className='mine-rail-table px-1 pb-1'>
        <Table density='kit' className='w-auto'>
          <caption className='sr-only'>
            참가제한지역별 낙찰 값 가운데와 공고 수. 지역을 누르면 오른쪽에 그 지역 분석이 나와요.
          </caption>
          <TableHeader>
            <TableRow>
              <TableHead scope='col' className='mine-rail-name'>
                지역
              </TableHead>
              <TableHead scope='col' className='text-end'>
                낙찰 값 가운데
              </TableHead>
              <TableHead scope='col' className='text-end'>
                공고
              </TableHead>
              <TableHead scope='col' className='text-end'>
                보통 참여
              </TableHead>
              <TableHead scope='col' className='text-end'>
                열린 공고
              </TableHead>
              <TableHead scope='col' className='text-end'>
                사업장
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.groups.map((group) => (
              <Fragment key={group.key}>
                <TableRow variant='group'>
                  <TableHead scope='rowgroup' colSpan={6}>
                    {group.heading} {group.rows.length}
                  </TableHead>
                </TableRow>
                {group.rows.map((row) => (
                  <TableRow
                    key={row.id}
                    data-state={row.current ? 'selected' : undefined}
                    className={row.current ? '[&>*]:bg-brand-weak' : undefined}
                  >
                    <TableHead scope='row' className='font-semibold'>
                      <Link
                        href={href(row)}
                        scroll={false}
                        aria-current={row.current ? 'true' : undefined}
                        className='text-ink-1 hover:underline aria-[current=true]:text-brand-strong'
                      >
                        {row.name}
                      </Link>
                    </TableHead>
                    <TableCell className='text-end tabular-nums'>
                      <AreaFigure figure={row.median} />
                    </TableCell>
                    <TableCell className='text-end tabular-nums'>
                      {formatCount(row.auctionCount)}
                    </TableCell>
                    <TableCell className='text-end tabular-nums'>
                      {row.participants === null ? '–' : <AreaFigure figure={row.participants} />}
                    </TableCell>
                    <TableCell className='text-end tabular-nums'>
                      {row.openCount === null ? '–' : formatCount(row.openCount)}
                    </TableCell>
                    <TableCell className='text-end tabular-nums'>
                      {row.businessCount === null ? '–' : formatCount(row.businessCount, '곳')}
                    </TableCell>
                  </TableRow>
                ))}
              </Fragment>
            ))}
          </TableBody>
        </Table>
      </div>

      <p className='mt-1 border-t border-line px-3 pt-3 pb-2 text-table'>
        <Link href='/analysis/national' className='font-semibold text-brand-strong hover:underline'>
          전국에서 다른 지역 보기 ›
        </Link>
      </p>
    </Card>
  );
}
