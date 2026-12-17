/**
 * @module 책임: 이 지역 학교 표 — 학교(학교 상세 링크)·공고·낙찰·최근 개찰·지금 열린 공고 — 를 공고 많은 순으로 그리고 처음 열다섯 줄 뒤를
 * 펼친다. 표는 판 폭을 다 쓰고, 학교 칸 폭을 정해 두고 숫자는 칸 앞에 붙인다 — 숫자를 칸 끝에 붙이면 학교 이름과 숫자 사이가 판 폭만큼 빈다
 * (layout-grammar 줄 안 빈칸).
 */
import Link from 'next/link';

import { buildSchoolRoute } from '@/routing/school';
import { formatCount } from '@/shared/lib/number-format';
import { Card } from '@/shared/ui/card';
import { ReadFailure } from '@/shared/ui/empty-state';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { MoreRows } from '@/app/(workspace)/analysis/areas/[eligibilityAreaId]/_components/more-rows';
import { FOLDED_ROW } from '@/app/(workspace)/analysis/areas/[eligibilityAreaId]/_utils/folded-row';
import type { Section } from '@/app/(workspace)/analysis/areas/[eligibilityAreaId]/_utils/present-area';
import type { SchoolRowView } from '@/app/(workspace)/analysis/areas/[eligibilityAreaId]/_utils/present-tables';

const FIRST_ROWS = 15;

export function AreaSchoolsTable({
  schools
}: {
  readonly schools: Section<{ readonly kind: 'rows'; readonly rows: readonly SchoolRowView[] }>;
}) {
  return (
    <Card variant='kit' className='gap-2 px-2 pt-5 pb-4'>
      <div className='flex items-baseline justify-between gap-3 px-3'>
        <h3 className='text-label font-bold text-ink-1'>이 지역 학교</h3>
        {schools.kind === 'rows' ? (
          <span className='text-table text-ink-3'>{formatCount(schools.rows.length, '곳')}</span>
        ) : null}
      </div>
      {schools.kind === 'unread' ? (
        <ReadFailure subject='이 지역 학교' />
      ) : schools.rows.length === 0 ? (
        <p className='px-3 py-2 text-table text-ink-3'>조건에 맞는 공고를 낸 학교가 없어요</p>
      ) : (
        <MoreRows rest={Math.max(0, schools.rows.length - FIRST_ROWS)} unit='곳' noun='학교'>
          <Table density='kit' className='table-fixed'>
            <caption className='sr-only'>이 지역 학교별 공고 수. 공고 많은 순이에요.</caption>
            <TableHeader>
              <TableRow>
                <TableHead scope='col' className='w-40 sm:w-52'>
                  학교
                </TableHead>
                <TableHead scope='col' className='text-left'>공고</TableHead>
                <TableHead scope='col' className='hidden text-left sm:table-cell'>
                  낙찰
                </TableHead>
                <TableHead scope='col' className='hidden text-left sm:table-cell'>
                  최근 개찰
                </TableHead>
                <TableHead scope='col' className='text-left'>열린 공고</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {schools.rows.map((row, index) => (
                <TableRow
                  key={row.organizationId}
                  className={index < FIRST_ROWS ? undefined : FOLDED_ROW}
                >
                  <TableHead scope='row' className='truncate font-semibold'>
                    <Link
                      href={buildSchoolRoute({ organizationId: row.organizationId })}
                      className='text-ink-1 hover:text-brand-strong hover:underline'
                    >
                      {row.name}
                    </Link>
                  </TableHead>
                  <TableCell className='text-left tabular-nums'>{formatCount(row.auctionCount)}</TableCell>
                  <TableCell className='hidden text-left tabular-nums sm:table-cell'>
                    {formatCount(row.awardedCount)}
                  </TableCell>
                  <TableCell className='hidden text-left tabular-nums sm:table-cell'>
                    {row.lastText}
                  </TableCell>
                  <TableCell className='text-left tabular-nums'>
                    {row.openCount === 0 ? '–' : formatCount(row.openCount)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </MoreRows>
      )}
    </Card>
  );
}
