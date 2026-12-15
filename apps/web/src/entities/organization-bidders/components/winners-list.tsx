/**
 * @module 책임: 기관 하나의 지난 낙찰 업체 목록(개찰·업체·낙찰 값, 낙찰 공고마다 한 줄)을 표로 그리고, 처음에는 여덟 줄만 두고 `N건 모두 보기`로 편다. 내 사업장
 * 줄은 빼지 않고 `내 사업장` 표지를 단다. 제목·기간 글은 부르는 화면이 slot으로 채운다.
 */
'use client';

import { type ReactNode, useState } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/shared/ui/table';

import type { WinnerLineView } from '../utils/winners-view';

const FIRST_ROWS = 8;

export function WinnersList({
  lines,
  caption,
  empty
}: {
  readonly lines: readonly WinnerLineView[];
  readonly caption: string;
  /** 낙찰 업체가 없을 때 그 자리에 둘 것이다. */
  readonly empty: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  if (lines.length === 0) return <>{empty}</>;
  const shown = open ? lines : lines.slice(0, FIRST_ROWS);
  return (
    <div className='grid gap-2'>
      <Table density='kit' data-slot='winners-list'>
        <TableCaption className='sr-only'>{caption}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead className='text-left'>개찰</TableHead>
            <TableHead className='text-left'>업체</TableHead>
            <TableHead>낙찰 값</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((line) => (
            <TableRow key={line.key}>
              <TableCell className='text-left text-ink-2'>{line.dateText}</TableCell>
              <TableCell className='max-w-56 text-left font-semibold text-ink-1'>
                <span className='flex min-w-0 items-center gap-2'>
                  <span className='truncate'>{line.name}</span>
                  {line.mine ? <Badge variant='kit'>내 사업장</Badge> : null}
                </span>
              </TableCell>
              <TableCell>{line.winningText}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {lines.length > FIRST_ROWS ? (
        <Button
          variant='chip'
          className='w-fit'
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? '접기' : `${formatCount(lines.length)} 모두 보기`}
        </Button>
      ) : null}
    </div>
  );
}
