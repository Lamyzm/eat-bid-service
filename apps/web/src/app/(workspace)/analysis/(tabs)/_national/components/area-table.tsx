/**
 * @module 책임: 지역 줄 표(지역·낙찰 공고·보통 참여·낙찰 값 가운데)를 그린다 — 전국 탭의 시군구 표와 넓은 창 전국 순위 판이 같은 열을 쓴다.
 * 지역 이름이 그 지역 판으로 가는 링크다.
 */
import Link from 'next/link';
import { Fragment } from 'react';

import { AreaFigure } from '@/entities/area-figure/components/area-figure';
import { formatCount } from '@/shared/lib/number-format';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import type { AreaTableRow } from '../utils/present-national';

export function AreaTable({
  caption,
  rows,
  whole,
  showSido = false
}: {
  readonly caption: string;
  readonly rows: readonly AreaTableRow[];
  /** 시도 전체를 연 공고 줄이다. 시군구 숫자와 겹쳐 세지 않게 묶음 머리 아래 따로 둔다. */
  readonly whole?: AreaTableRow | null;
  /** 전국 순위처럼 여러 시도가 섞이면 시도 열을 더한다. */
  readonly showSido?: boolean;
}) {
  const columns = showSido ? 5 : 4;
  const line = (row: AreaTableRow) => (
    <TableRow key={row.id}>
      <TableHead scope='row'>
        <Link href={row.href} className='text-ink-1 hover:text-brand-strong hover:underline'>
          {row.name}
        </Link>
      </TableHead>
      {showSido ? <TableCell className='text-left'>{row.sido ?? '–'}</TableCell> : null}
      <TableCell className='tabular-nums'>{formatCount(row.auctionCount)}</TableCell>
      <TableCell className='tabular-nums'>
        <AreaFigure figure={row.participants} />
      </TableCell>
      <TableCell className='tabular-nums'>
        <AreaFigure figure={row.median} />
      </TableCell>
    </TableRow>
  );
  return (
    // 표는 판 폭을 채운다(core9). 판 폭은 판 꼴 CSS가 칸 넷이 읽히는 폭으로 묶어 이름과 숫자 사이가 크게 벌어지지 않는다.
    <Table density='kit'>
      <caption className='sr-only'>{caption}</caption>
      <TableHeader>
        <TableRow>
          {/* 이름 칸은 글자 폭(`w-px`)이고 남는 폭은 숫자 칸들이 나눠 갖는다 — 표가 판을 채워도 이름과 첫 숫자 사이가 크게 벌어지지 않는다. */}
          <TableHead scope='col' className='w-px'>
            지역
          </TableHead>
          {showSido ? (
            <TableHead scope='col' className='text-left'>
              시도
            </TableHead>
          ) : null}
          <TableHead scope='col'>낙찰 공고</TableHead>
          <TableHead scope='col'>보통 참여</TableHead>
          <TableHead scope='col'>
            {/* 좁은 표(375)에서는 머리를 줄여 값의 %p가 잘리지 않게 한다. */}
            <span className='hidden @sm/table:inline'>낙찰 값 가운데</span>
            <span className='@sm/table:hidden'>가운데 값</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(line)}
        {whole === undefined || whole === null ? null : (
          <Fragment>
            <TableRow variant='group'>
              <TableHead scope='rowgroup' colSpan={columns} className='whitespace-normal'>
                시도 전체를 연 공고 · 위 숫자에는 포함되지 않아요
              </TableHead>
            </TableRow>
            {line(whole)}
          </Fragment>
        )}
      </TableBody>
    </Table>
  );
}
