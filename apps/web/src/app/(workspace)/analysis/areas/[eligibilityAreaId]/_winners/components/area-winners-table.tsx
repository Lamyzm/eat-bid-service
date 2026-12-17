/**
 * @module 책임: 이 지역 낙찰 업체 표 — 업체 실명(내 사업장이면 표지)·낙찰 수·최근 낙찰일 — 을 낙찰 많은 순으로 그리고 처음 열두 줄 뒤를 펼친다.
 * 표는 내용 폭만큼만 선다(이름과 숫자 사이가 판 폭으로 벌어지지 않게). 업체 상세 링크는 두지 않는다(업체 화면은 이 판 밖의 일). 다른 업체가 eatbid를 쓰는지는 말하지 않는다.
 */
import { formatCount } from '@/shared/lib/number-format';
import { Badge } from '@/shared/ui/badge';
import { Card } from '@/shared/ui/card';
import { ReadFailure } from '@/shared/ui/empty-state';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { MoreRows } from '@/app/(workspace)/analysis/areas/[eligibilityAreaId]/_components/more-rows';
import { FOLDED_ROW } from '@/app/(workspace)/analysis/areas/[eligibilityAreaId]/_utils/folded-row';
import type { Section } from '@/app/(workspace)/analysis/areas/[eligibilityAreaId]/_utils/present-area';
import type { WinnerRowView } from '@/app/(workspace)/analysis/areas/[eligibilityAreaId]/_utils/present-tables';

const FIRST_ROWS = 12;

export function AreaWinnersTable({
  winners
}: {
  readonly winners: Section<{ readonly kind: 'rows'; readonly rows: readonly WinnerRowView[] }>;
}) {
  return (
    <Card variant='kit' className='gap-2 px-2 pt-5 pb-4'>
      <div className='flex items-baseline justify-between gap-3 px-3'>
        <h3 className='text-label font-bold text-ink-1'>낙찰 업체</h3>
        {winners.kind === 'rows' ? (
          <span className='text-table text-ink-3'>{formatCount(winners.rows.length, '곳')}</span>
        ) : null}
      </div>
      {winners.kind === 'unread' ? (
        <ReadFailure subject='낙찰 업체' />
      ) : winners.rows.length === 0 ? (
        <p className='px-3 py-2 text-table text-ink-3'>조건에 맞는 낙찰 업체가 없어요</p>
      ) : (
        <MoreRows rest={Math.max(0, winners.rows.length - FIRST_ROWS)} unit='곳' noun='업체'>
          <Table density='kit' className='w-auto'>
            <caption className='sr-only'>이 지역 낙찰 업체별 낙찰 수. 낙찰 많은 순이에요.</caption>
            <TableHeader>
              <TableRow>
                <TableHead scope='col'>업체</TableHead>
                <TableHead scope='col' className='text-end'>
                  낙찰
                </TableHead>
                <TableHead scope='col' className='text-end'>
                  최근 낙찰
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {winners.rows.map((row, index) => (
                <TableRow
                  key={row.supplierPartyId}
                  className={index < FIRST_ROWS ? undefined : FOLDED_ROW}
                >
                  <TableHead scope='row' className='font-semibold'>
                    <span className='flex min-w-0 items-center gap-1.5'>
                      <span title={row.name} className='max-w-40 truncate text-ink-1'>
                        {row.name}
                      </span>
                      {row.mine ? <Badge variant='kit'>내 사업장</Badge> : null}
                    </span>
                  </TableHead>
                  <TableCell className='text-end tabular-nums'>
                    {formatCount(row.wonCount)}
                  </TableCell>
                  <TableCell className='text-end tabular-nums'>{row.lastText}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </MoreRows>
      )}
    </Card>
  );
}
