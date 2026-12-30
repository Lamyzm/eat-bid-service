/**
 * @module 책임: 내가 넣은 값과 값 방식 넷의 낙찰 건수와 금액을 견주는 표를 그린다. 높은 창(모니터)에서만 서고 낮은 창에서는 막대가 그 자리를 쓴다(`missed.css`).
 * 방식 셋의 숫자를 읽는 동안에도 높이와 열 폭이 같아 위의 막대와 이미 읽던 숫자가 움직이지 않는다.
 */
import { MergedName } from '@/entities/value-method/components/merged-name';
import { cn } from '@/shared/lib/cn';
import { Skeleton } from '@/shared/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import type { MethodRow } from '../utils/present-methods';

const HEAD =
  'h-(--method-head) px-2.5 pt-0 pb-1.5 text-right text-table font-medium text-tile-sub first:text-left';
/** 줄 바탕은 칸이 칠하고 양 끝 칸만 둥글린다. 줄(`tr`)은 반경을 그리지 않는다. */
const CELL =
  'h-(--method-row) border-t border-tile-line px-2.5 py-0 text-right text-control text-tile-ink group-data-shown/method:border-transparent group-data-shown/method:bg-tile-ink group-data-shown/method:text-tile-ground group-data-shown/method:first:rounded-l-cta group-data-shown/method:last:rounded-r-cta';

export function MethodTable({
  rows,
  reading
}: {
  readonly rows: readonly MethodRow[];
  readonly reading: boolean;
}) {
  return (
    <div data-slot='missed-methods'>
      <Table
        aria-label='넣은 값마다 낙찰'
        className='table-fixed border-separate border-spacing-0 tabular-nums'
      >
        <TableHeader>
          <TableRow className='border-0 hover:bg-transparent'>
            <TableHead scope='col' className={HEAD}>
              넣은 값
            </TableHead>
            <TableHead scope='col' className={cn(HEAD, 'w-22')}>
              낙찰
            </TableHead>
            <TableHead scope='col' className={cn(HEAD, 'w-36')}>
              낙찰 금액
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ name, sole, note, shown, figures }) => (
            <TableRow
              key={name}
              data-shown={shown || undefined}
              className='group/method border-0 hover:bg-transparent'
            >
              <TableHead scope='row' className={cn(CELL, 'text-left font-bold')}>
                <MergedName name={name} sole={sole} />
                {note !== null && (
                  <small className='block text-table leading-tight font-medium opacity-80'>
                    {note}
                  </small>
                )}
              </TableHead>
              <TableCell className={cn(CELL, 'text-subhead font-bold')}>
                {figures?.won ?? <Blank reading={reading} className='w-12' />}
              </TableCell>
              <TableCell className={CELL}>
                {figures?.amount ?? <Blank reading={reading} className='w-24' />}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function Blank({ reading, className }: { readonly reading: boolean; readonly className: string }) {
  if (!reading) return '–';
  return <Skeleton className={cn('ml-auto h-4 bg-tile-track', className)} />;
}
