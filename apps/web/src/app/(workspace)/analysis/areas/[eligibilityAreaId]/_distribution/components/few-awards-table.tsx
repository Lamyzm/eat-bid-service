/**
 * @module 책임: 표본이 50건 아래라 점 그림을 그리지 않는 지역의 그림 자리 — `–`의 까닭 한 줄과 낙찰 공고 표(개찰일·학교·하한선과 차이) — 를
 * 그린다. 숫자를 내지 않아도 공고 하나하나는 보여 준다(05 §5.6).
 */
import Link from 'next/link';

import { buildAuctionRoute } from '@/routing/auction';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import type { FewAwardRow } from '../utils/present-awards';

export function FewAwardsTable({
  reason,
  rows
}: {
  readonly reason: string;
  readonly rows: readonly FewAwardRow[];
}) {
  return (
    <div className='grid gap-2'>
      <p className='text-table text-ink-3'>{reason}</p>
      {rows.length === 0 ? (
        <p className='py-2 text-table text-ink-3'>조건에 맞는 낙찰 공고가 없어요</p>
      ) : (
        <Table density='kit'>
          <caption className='sr-only'>이 지역 낙찰 공고. 최근 개찰 순이에요.</caption>
          <TableHeader>
            <TableRow>
              <TableHead scope='col'>개찰</TableHead>
              <TableHead scope='col'>학교</TableHead>
              <TableHead scope='col' className='text-end'>
                하한선과 차이
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.auctionId}>
                <TableCell className='tabular-nums'>{row.dateText}</TableCell>
                <TableHead scope='row' className='font-semibold'>
                  <Link
                    href={buildAuctionRoute({ auctionId: row.auctionId })}
                    className='text-ink-1 hover:underline'
                  >
                    {row.schoolName}
                  </Link>
                </TableHead>
                <TableCell className='text-end tabular-nums'>{row.gapText}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
