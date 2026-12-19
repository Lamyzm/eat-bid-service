/**
 * @module 책임: 사업장 하나의 달별 표(달 · 셈한 공고 · 실제 낙찰 `내 값` · 값만 바꿔 센 낙찰 `eatbid 값`, 최근 달이 위)를 그린다. 요약 표의
 * 펼침 줄과 넓은 화면의 옆 판이 같은 표를 쓴다. eatbid 값에 표본 안 달의 값이 섞인 달은 달 이름 아래 `학습에 쓴 달` 표지만 단다(PDR-0034).
 */
import { formatCount } from '@/shared/lib/number-format';
import {
  Table,
  TableBody,
  TableCell,
  TableCellSub,
  TableHead,
  TableHeader,
  TableRow
} from '@/shared/ui/table';

import type { BusinessLine } from '../utils/present-monthly-report';
import { WinCell } from './win-cell';

export function MonthLines({ business }: { readonly business: BusinessLine }) {
  if (business.months.length === 0)
    return <p className='px-3 py-4 text-table text-ink-3'>비교한 공고가 있는 달이 없어요.</p>;
  return (
    // 넓은 판에서 네 칸이 판 끝까지 벌어지면 달과 숫자 사이가 판의 4분의 1 넘게 빈다(layout-grammar 줄 안 빈칸). 그래서 표 폭을
    // 묶고, 달·셈한 공고는 내용 폭으로 두며 두 낙찰 칸이 남는 폭을 나눈다. 한 줄 칸(달·셈한 공고)은 두 줄 칸의 건수 줄에 맞춘다.
    <Table density='kit' className='max-w-lg'>
      <caption className='sr-only'>{business.name} 월별 낙찰</caption>
      <colgroup>
        <col />
        <col />
        <col className='w-1/3' />
        <col className='w-1/3' />
      </colgroup>
      <TableHeader>
        <TableRow>
          <TableHead aria-hidden />
          <TableHead aria-hidden />
          <TableHead scope='col' className='text-center'>
            <span className='block border-b border-line pb-1'>실제 낙찰</span>
          </TableHead>
          <TableHead scope='col' className='text-center'>
            <span className='block border-b border-line pb-1'>eatbid 값이었다면</span>
          </TableHead>
        </TableRow>
        <TableRow>
          <TableHead scope='col'>달</TableHead>
          <TableHead scope='col'>비교한 공고</TableHead>
          <TableHead scope='col'>내 값</TableHead>
          <TableHead scope='col'>eatbid 값</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {business.months.map((month) => (
          <TableRow key={month.month}>
            <TableHead scope='row' className='align-top pt-1'>
              {month.label}
              {month.inSample ? <TableCellSub> 학습에 쓴 달</TableCellSub> : null}
            </TableHead>
            <TableCell className='align-top pt-1'>{formatCount(month.counted)}</TableCell>
            <WinCell tally={month.mine} tone='mine' />
            <WinCell tally={month.ours} tone='ours' />
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
