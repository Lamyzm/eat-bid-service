/** @module 책임: 펼친 칸의 표 — 판을 내려도 남는 머리 줄, 고르는 줄과 그 안의 공고 상세 링크, 두 줄 칸 — 의 모양을 한 곳에서 정한다. 열 폭은 부르는 칸이 정한다. */
'use client';

import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';

import { buildAuctionRoute } from '@/routing/auction';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Table, TableCell, TableHead, TableRow } from '@/shared/ui/table';

import { QUIET_LINK } from './notice-link';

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

/** 고르는 줄이다. 학교 이름 링크(좁은 표에서는 그 바로 아래까지)만 빼고 줄 어디를 눌러도 `RowNotice`의 고르기 단추가 눌린다. */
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

/**
 * 줄의 학교 이름과 고르기 단추다. 이름은 공고 상세로 가는 링크이고, 단추는 줄 전체에 깔려 옆 카드를 바꾼다. 링크가 단추보다 뒤에 있어 그 위에 놓인다.
 * Tab은 고른 줄의 단추와 링크에만 가고, 다른 줄은 화살표로 옮긴 뒤에 간다.
 */
export function RowNotice({
  auctionId,
  name,
  picked,
  onPick
}: {
  readonly auctionId: string;
  readonly name: string;
  readonly picked: boolean;
  readonly onPick: (auctionId: string) => void;
}) {
  const tabIndex = picked ? 0 : -1;
  return (
    <>
      <Button
        variant='ghost'
        interaction='quiet'
        data-row-pick={auctionId}
        aria-label={`${name} 공고 값 보기`}
        aria-pressed={picked}
        tabIndex={tabIndex}
        className='absolute inset-0 h-auto rounded-focus p-0 hover:bg-transparent focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-brand'
        onClick={() => onPick(auctionId)}
      />
      <Link
        href={buildAuctionRoute({ auctionId })}
        // 줄마다 상세를 미리 받으면 목록을 여는 것만으로 요청이 수십 번 나간다.
        prefetch={false}
        tabIndex={tabIndex}
        title={name}
        // 좁은 표는 손가락으로 누른다. 줄 높이와 글 자리는 그대로 두고 누르는 자리만 44px 넘게 넓힌다.
        className={cn(
          QUIET_LINK,
          'relative block w-fit truncate text-control text-ink-1 @max-xl/table:-mt-1.5 @max-xl/table:-mb-4.5 @max-xl/table:pt-1.5 @max-xl/table:pb-4.5'
        )}
      >
        {name}
      </Link>
    </>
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
