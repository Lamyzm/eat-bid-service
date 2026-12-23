/**
 * @module 책임: 실제 결과와 값 방식 넷을 같은 열로 견주는 표를 그린다. 방식 줄을 누르면 위 숫자·막대와 오른쪽 공고가 그 방식으로 바뀐다. 방식마다 값이 있던
 * 공고가 달라 낙찰 수 아래에 견준 공고 수를 함께 보인다.
 */
'use client';

import type { ValueMethod } from '@eatbid/contracts/api/v1/me';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { FlowText } from '@/shared/ui/flow-number';
import { PickedMark, useMarkTrail, type MarkTrail } from '@/shared/ui/picked-mark';
import { Skeleton } from '@/shared/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { placeholderRows, type MethodRow, type ReplayFigures } from '../utils/present-methods';
import './missed.css';

const HEAD =
  'h-auto px-1 pt-0 pb-1 text-right align-bottom text-table leading-tight font-semibold whitespace-normal break-keep text-tile-sub first:pl-2.5 last:pr-2.5';
/** 줄 바탕은 칸이 칠하고 양 끝 칸만 둥글린다 — 줄(`tr`)은 반경을 그리지 않는다. */
const CELL =
  'h-8 border-t border-tile-line px-1 py-0.5 text-right text-label @max-sm/tile-side:group-data-[line=actual]/method:h-6 first:rounded-l-cta first:pl-2.5 last:rounded-r-cta last:pr-2.5 group-data-[line=choice]/method:group-hover/method:bg-tile-track group-data-[line=picked]/method:text-tile-ground';

/** 줄 안의 흐린 글이다. 투명도(`opacity`)로 흐리게 하면 그 글이 줄 전체를 덮은 단추 위로 올라와 눌러도 방식이 바뀌지 않는다. */
const SOFT = 'text-table leading-tight text-current/85';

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
  const mark = useMarkTrail();
  return (
    <div data-slot='method-table'>
      <Table className='border-separate border-spacing-0 tabular-nums'>
        <TableHeader>
          <TableRow className='hover:bg-transparent'>
            <TableHead scope='col' className={HEAD}>
              <span className='sr-only'>넣은 값</span>
            </TableHead>
            <TableHead scope='col' className={HEAD}>
              낙찰
            </TableHead>
            <TableHead scope='col' data-column='amount' className={HEAD}>
              낙찰 금액
            </TableHead>
            <TableHead
              scope='col'
              className={cn(
                HEAD,
                'min-w-22 @[21rem]/tile-side:@max-sm/tile-side:whitespace-nowrap'
              )}
            >
              낙찰받지 못한 공고 중
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <MethodLine
              key={row.name}
              row={row}
              picked={row.method === picked}
              mark={mark}
              onPick={onPick}
              onIntent={onIntent}
            />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

const ignore = () => undefined;

/** 읽는 동안의 표다. 다 읽은 표와 같은 표를 보이지 않게 그려 높이가 어느 창에서나 같다. */
export function MethodTableSkeleton({ figures }: { readonly figures: ReplayFigures }) {
  return (
    <div inert className='relative shrink-0'>
      <div className='invisible'>
        <MethodTable
          rows={placeholderRows(figures)}
          picked='selected'
          onPick={ignore}
          onIntent={ignore}
        />
      </div>
      <Skeleton className='absolute inset-0 bg-tile-track' />
    </div>
  );
}

function lineOf(method: MethodRow['method'], picked: boolean): 'actual' | 'picked' | 'choice' {
  if (method === null) return 'actual';
  return picked ? 'picked' : 'choice';
}

function MethodLine({
  row: { method, name, note, won, wonMissed, amount, compared },
  picked,
  mark,
  onPick,
  onIntent
}: {
  readonly row: MethodRow;
  readonly picked: boolean;
  /** 고른 줄의 바탕이 줄 사이를 미끄러질 때 이어받는 앞자리다. */
  readonly mark: MarkTrail;
  readonly onPick: (method: ValueMethod) => void;
  readonly onIntent: (method: ValueMethod) => void;
}) {
  return (
    <TableRow
      data-line={lineOf(method, picked)}
      className={cn(
        'group/method relative isolate border-0 hover:bg-transparent',
        // 바탕이 미끄러져 오는 동안 이웃 줄에 가리지 않게 고른 줄을 위에 둔다.
        picked && 'z-1'
      )}
    >
      <TableHead scope='row' className={cn(CELL, 'w-full text-left font-semibold text-inherit')}>
        {picked ? <PickedMark trail={mark} className='-z-1 rounded-cta bg-tile-ink' /> : null}
        {method === null ? (
          <span data-tile-tone='sky' className='text-tile-sub'>
            {name}
          </span>
        ) : (
          <Button
            variant='ghost'
            interaction='quiet'
            aria-pressed={picked}
            className='static h-auto justify-start rounded-focus p-0 text-label leading-tight font-semibold text-inherit after:absolute after:inset-0 after:rounded-cta hover:bg-transparent hover:text-inherit focus-visible:ring-0 focus-visible:after:outline-2 focus-visible:after:-outline-offset-4 focus-visible:after:outline-current'
            onPointerEnter={() => onIntent(method)}
            onFocus={() => onIntent(method)}
            onClick={() => onPick(method)}
          >
            {name}
          </Button>
        )}
        <span data-slot='method-note' className={cn(SOFT, 'font-medium')}>
          {note}
        </span>
      </TableHead>
      <TableCell className={CELL}>
        <span data-slot='method-won'>
          <span data-slot='method-compared' className={SOFT}>
            <FlowText>{`${compared} 중`}</FlowText>
          </span>
          <b className='text-subhead leading-none font-bold'>
            <FlowText>{won}</FlowText>
          </b>
        </span>
      </TableCell>
      <TableCell data-column='amount' className={CELL}>
        <FlowText>{amount}</FlowText>
      </TableCell>
      <TableCell className={CELL}>
        <FlowText>{wonMissed ?? '–'}</FlowText>
      </TableCell>
    </TableRow>
  );
}
