/**
 * @module 책임: 사업장 하나의 달별 표(달 · 셈한 공고 · 실제 낙찰 `내 값` · 값만 바꿔 센 낙찰 `eatbid 값`, 최근 달이 위)를 그린다. 요약 표의
 * 펼침 줄과 넓은 화면의 옆 판이 같은 표를 쓴다.
 */
import { formatCount } from '@/shared/lib/number-format';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import type { BusinessLine } from '../utils/present-monthly-report';
import { WinCell } from './win-cell';

export function MonthLines({ business }: { readonly business: BusinessLine }) {
  if (business.months.length === 0)
    return <p className='px-3 py-4 text-table text-ink-3'>셈한 공고가 있던 달이 없어요.</p>;
  return (
    <Table density='kit'>
      <caption className='sr-only'>{business.name} 달마다 낙찰</caption>
      <TableHeader>
        <TableRow>
          <TableHead aria-hidden />
          <TableHead aria-hidden />
          <TableHead scope='col' className='text-center'>
            <span className='block border-b border-line pb-1'>실제 낙찰</span>
          </TableHead>
          <TableHead scope='col' className='text-center'>
            <span className='block border-b border-line pb-1'>값만 바꿔 센 낙찰</span>
          </TableHead>
        </TableRow>
        <TableRow>
          <TableHead scope='col'>달</TableHead>
          <TableHead scope='col'>셈한 공고</TableHead>
          <TableHead scope='col'>내 값</TableHead>
          <TableHead scope='col'>eatbid 값</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {business.months.map((month) => (
          <TableRow key={month.month}>
            <TableHead scope='row'>{month.label}</TableHead>
            <TableCell>{formatCount(month.counted)}건</TableCell>
            <WinCell tally={month.mine} tone='mine' />
            <WinCell tally={month.ours} tone='ours' />
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
