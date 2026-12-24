/** @module 책임: 펼친 칸의 표 — 판을 내려도 남는 머리 줄, 고르는 줄, 두 줄 칸 — 의 모양을 한 곳에서 정한다. 열 폭은 부르는 칸이 정한다. */
'use client';

import type { ComponentProps, ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Table, TableCell, TableHead, TableRow } from '@/shared/ui/table';

export function BoardTable({ className, ...props }: ComponentProps<typeof Table>) {
  return (
    // 표가 스스로 만드는 가로 스크롤 상자를 풀어야 머리 줄이 판의 스크롤에 붙는다.
    <div className='[&>[data-slot=table-container]]:overflow-visible'>
      <Table
        density='kit'
        className={cn(
          'table-fixed [&_:is(th,td)]:px-1.5 [&_thead]:sticky [&_thead]:top-0 [&_thead]:z-1 [&_thead]:bg-panel',
          className
        )}
        {...props}
      />
    </div>
  );
}

/** 고르는 줄이다. 줄 어디를 눌러도 첫 칸의 `RowPick`이 눌린다. */
export function PickRow({
  picked,
  children
}: {
  readonly picked: boolean;
  readonly children: ReactNode;
}) {
  return (
    <TableRow
      data-picked={picked}
      className='relative data-[picked=true]:[&>*]:bg-(--eb-tile-teal-picked)'
    >
      {children}
    </TableRow>
  );
}

export function RowPick({
  id,
  picked,
  reachable,
  onPick,
  children
}: {
  readonly id: string;
  readonly picked: boolean;
  /** Tab으로 닿는 줄이다. 표에서 한 줄만 그렇고 나머지는 화살표로 간다. */
  readonly reachable: boolean;
  readonly onPick: (id: string) => void;
  readonly children: ReactNode;
}) {
  return (
    <Button
      variant='ghost'
      interaction='quiet'
      data-row-pick={id}
      aria-pressed={picked}
      tabIndex={reachable ? 0 : -1}
      className='static block h-auto max-w-full min-w-0 truncate rounded-focus p-0 text-left text-control font-bold text-ink-1 after:absolute after:inset-0 hover:bg-transparent focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand'
      onClick={() => onPick(id)}
    >
      {children}
    </Button>
  );
}

/** 값과 그 아래 작은 글(차이, 사업장)이 함께 서는 칸이다. */
export function PairCell({
  value,
  sub,
  className
}: {
  readonly value: ReactNode;
  readonly sub?: ReactNode;
  readonly className?: string;
}) {
  return (
    <TableCell className={cn('py-1.5 text-label leading-tight font-bold', className)}>
      {value}
      {sub === undefined ? null : (
        // 좁은 판에서 줄어든 업체·품목 이름을 가리키면 다 읽는다.
        <span
          title={typeof sub === 'string' ? sub : undefined}
          className='mt-0.5 block truncate text-table font-medium text-ink-3'
        >
          {sub}
        </span>
      )}
    </TableCell>
  );
}

/** 날짜로 묶은 줄의 머리다. */
export function DayRow({
  columns,
  children
}: {
  readonly columns: number;
  readonly children: ReactNode;
}) {
  return (
    <TableRow variant='group'>
      <TableHead scope='rowgroup' colSpan={columns} className='border-b-0 tabular-nums'>
        {children}
      </TableHead>
    </TableRow>
  );
}
