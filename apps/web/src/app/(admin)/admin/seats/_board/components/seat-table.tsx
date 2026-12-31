/**
 * @module 책임: 자리 표를 그린다 — 스크롤해도 위에 붙는 품목 제목, 묶음마다의 줄, 맨 아래에 접어 둔 공고 없는 지역(#1600). 좁은 폭에서는 품목 하나를 골라
 * 그 칸만 보인다.
 */
'use client';

import { memo, useState } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group';

import {
  SEAT_ITEMS,
  sidoSpanAt,
  type SeatBoardView,
  type SeatCell,
  type SeatRow
} from '../utils/present-seats';
import { SeatLine } from './seat-line';

interface SeatTableProps {
  readonly board: SeatBoardView;
  readonly pickedId: string | null;
  readonly onOpen: (areaCodeValueId: string, item: SeatCell['item']) => void;
}

const HEAD = 'h-11 border-b border-line text-table font-semibold text-ink-3';

export const SeatTable = memo(function SeatTable({ board, pickedId, onOpen }: SeatTableProps) {
  const [narrowItem, setNarrowItem] = useState(SEAT_ITEMS[0]!);
  const [quietOpen, setQuietOpen] = useState(false);
  const lines = (rows: readonly SeatRow[]) =>
    rows.map((row, index) => (
      <SeatLine
        key={row.areaCodeValueId}
        row={row}
        sidoSpan={sidoSpanAt(rows, index)}
        narrowItem={narrowItem}
        pickedId={pickedId}
        onOpen={onOpen}
      />
    ));
  return (
    <>
      <div className='-mx-4 -my-1 overflow-x-auto px-4 py-1 @4xl/seats:hidden'>
        <ToggleGroup
          aria-label='품목'
          value={[narrowItem]}
          onValueChange={([next]) => {
            const item = SEAT_ITEMS.find((candidate) => candidate === next);
            if (item !== undefined) setNarrowItem(item);
          }}
          className='gap-1'
        >
          {SEAT_ITEMS.map((item) => (
            <ToggleGroupItem
              key={item}
              value={item}
              className='pressable h-10 rounded-control bg-panel px-3 text-label font-semibold text-ink-2 hover:bg-press hover:text-ink-1 aria-pressed:bg-brand aria-pressed:text-on-brand'
            >
              {item}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      {/* 표가 스스로 만드는 가로 스크롤 상자를 풀어야 품목 제목이 화면의 스크롤에 붙는다. */}
      <div className='overflow-clip rounded-panel bg-panel [&>[data-slot=table-container]]:overflow-visible'>
        <Table aria-label='자리' className='table-fixed border-separate border-spacing-0'>
          <TableHeader className='sticky top-16 z-10 bg-panel'>
            <TableRow className='hover:bg-transparent'>
              <TableHead scope='col' className={cn(HEAD, 'hidden w-19 ps-4 @4xl/seats:table-cell')}>
                시도
              </TableHead>
              <TableHead
                scope='col'
                className={cn(HEAD, 'w-2/5 ps-4 @4xl/seats:w-36 @4xl/seats:ps-2')}
              >
                지역, 최근 1년 공고
              </TableHead>
              {SEAT_ITEMS.map((item) => (
                <TableHead
                  key={item}
                  scope='col'
                  className={cn(
                    HEAD,
                    'px-3',
                    item !== narrowItem && 'hidden @4xl/seats:table-cell'
                  )}
                >
                  {item}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          {board.sections.map((section) => (
            <TableBody key={section.key}>
              {section.title === null ? null : (
                <TableRow className='bg-surface hover:bg-surface'>
                  <GroupHead>{section.title}</GroupHead>
                </TableRow>
              )}
              {lines(section.rows)}
            </TableBody>
          ))}
          {board.quiet.length === 0 ? null : (
            <TableBody>
              <TableRow className='hover:bg-transparent has-aria-expanded:bg-transparent'>
                <GroupHead>
                  <Button
                    variant='ghost'
                    size='sm'
                    aria-expanded={quietOpen}
                    onClick={() => setQuietOpen(!quietOpen)}
                    className='-ms-2 gap-1 px-2 text-label font-semibold text-ink-2 aria-expanded:bg-transparent'
                  >
                    최근 1년간 따로 나온 공고가 없는 지역 {formatCount(board.quiet.length, '곳')}
                    <Icons.chevronDown
                      aria-hidden
                      className={cn('transition-transform', quietOpen && 'rotate-180')}
                    />
                  </Button>
                </GroupHead>
              </TableRow>
              {quietOpen ? lines(board.quiet) : null}
            </TableBody>
          )}
        </Table>
      </div>
    </>
  );
});

/** 좁은 폭에서는 두 칸만 남는다. 묶음 제목이 숨긴 칸까지 이어지면 그 칸의 자리가 빈칸으로 남으므로 나머지를 따로 두고 함께 숨긴다. */
function GroupHead({ children }: { readonly children: React.ReactNode }) {
  return (
    <>
      <TableHead
        scope='rowgroup'
        colSpan={2}
        className='h-11 border-b border-line ps-4 text-label font-semibold text-ink-2'
      >
        {children}
      </TableHead>
      <TableCell
        colSpan={SEAT_ITEMS.length}
        className='hidden border-b border-line @4xl/seats:table-cell'
      />
    </>
  );
}
