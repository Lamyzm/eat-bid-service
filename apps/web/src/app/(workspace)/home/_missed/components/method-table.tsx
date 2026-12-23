/**
 * @module 책임: 실제 결과와 값 방식 넷을 같은 열로 견주는 표를 그린다. 방식 줄을 누르면 위 숫자·막대와 오른쪽 공고가 그 방식으로 바뀐다. 방식마다 값이 있던
 * 공고가 달라 줄마다 견준 공고 수를 함께 보인다.
 */
import type { ValueMethod } from '@eatbid/contracts/api/v1/me';

import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import type { MethodRow } from '../utils/present-methods';
import './missed.css';

const HEAD =
  'h-auto px-1.5 pt-0 pb-1 text-right align-bottom text-table leading-tight font-semibold whitespace-normal break-keep text-tile-sub first:pl-2.5 last:pr-2.5';
/** 줄 바탕은 칸이 칠하고 양 끝 칸만 둥글린다 — 줄(`tr`)은 반경을 그리지 않는다. */
const CELL =
  'border-t border-tile-line px-1.5 py-1 text-right text-label first:rounded-l-cta first:pl-2.5 last:rounded-r-cta last:pr-2.5 group-data-[line=choice]/method:group-hover/method:bg-tile-track group-data-[line=picked]/method:bg-tile-ink group-data-[line=picked]/method:text-tile-ground';

export function MethodTable({
  rows,
  picked,
  onPick,
  onIntent
}: {
  readonly rows: readonly MethodRow[];
  readonly picked: ValueMethod;
  readonly onPick: (method: ValueMethod) => void;
  readonly onIntent: (method: ValueMethod) => void;
}) {
  return (
    <div className='shrink-0'>
      <Table className='border-separate border-spacing-0 tabular-nums'>
        <TableHeader>
          <TableRow className='hover:bg-transparent'>
            <TableHead scope='col' className={HEAD}>
              <span className='sr-only'>넣은 값</span>
            </TableHead>
            <TableHead scope='col' className={HEAD}>
              낙찰
            </TableHead>
            <TableHead scope='col' className={HEAD}>
              낙찰받지 못한 공고 중
            </TableHead>
            <TableHead scope='col' className={HEAD}>
              낙찰 금액
            </TableHead>
            <TableHead scope='col' className={HEAD}>
              견준 공고
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <MethodLine
              key={row.name}
              row={row}
              picked={row.method === picked}
              onPick={onPick}
              onIntent={onIntent}
            />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function MethodLine({
  row: { method, name, note, won, wonMissed, amount, compared },
  picked,
  onPick,
  onIntent
}: {
  readonly row: MethodRow;
  readonly picked: boolean;
  readonly onPick: (method: ValueMethod) => void;
  readonly onIntent: (method: ValueMethod) => void;
}) {
  return (
    <TableRow
      data-line={method === null ? 'actual' : picked ? 'picked' : 'choice'}
      className='group/method relative border-0 hover:bg-transparent'
    >
      <TableHead
        scope='row'
        className={cn(CELL, 'h-auto w-full text-left font-semibold text-inherit')}
      >
        {method === null ? (
          <span data-tile-tone='sky' className='text-tile-sub'>
            {name}
          </span>
        ) : (
          <Button
            variant='ghost'
            interaction='quiet'
            aria-pressed={picked}
            className='static h-auto justify-start rounded-focus p-0 text-label font-semibold text-inherit after:absolute after:inset-0 hover:bg-transparent hover:text-inherit'
            onPointerEnter={() => onIntent(method)}
            onFocus={() => onIntent(method)}
            onClick={() => onPick(method)}
          >
            {name}
          </Button>
        )}
        <span data-slot='method-note' className='text-table leading-tight font-medium opacity-85'>
          {note}
        </span>
      </TableHead>
      <TableCell className={cn(CELL, 'text-subhead font-bold')}>{won}</TableCell>
      <TableCell className={CELL}>{wonMissed ?? '–'}</TableCell>
      <TableCell className={CELL}>{amount}</TableCell>
      <TableCell className={CELL}>{compared}</TableCell>
    </TableRow>
  );
}
