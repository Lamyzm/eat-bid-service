/**
 * @module 책임: 사업장 하나가 그 달에 셈한 공고 목록(개찰 날 · 학교 · 낙찰 값 · 내 값과 결과 · eatbid 값과 그 값이면의 결과)을 그린다.
 * 넓은 화면의 셋째 칸이다(#744). 내 금액과 eatbid 값이 원 단위로 다른 공고에 `eatbid 값과 다르게 넣음`을 단다(PDR-0018 결정 3).
 * eatbid 값은 지금 방식으로 다시 계산한 값이고(PDR-0034), 모델을 고르거나 학습할 때 본 달의 값이면 `학습에 쓴 달` 표지만 단다.
 */
import { cn } from '@/shared/lib/cn';
import { formatBidValuePercent, formatValuePercent } from '@/shared/lib/number-format';
import { Badge } from '@/shared/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableCellSub,
  TableHead,
  TableHeader,
  TableRow
} from '@/shared/ui/table';

import type { BusinessLine, NoticeResult } from '../utils/present-monthly-report';

const RESULT_WORD: Record<NoticeResult, string> = {
  won: '낙찰',
  above: '하한 위',
  below: '하한미달',
  unknown: '결과 모름'
};

function Result({ result }: { readonly result: NoticeResult | null }) {
  if (result === null)
    return (
      <TableCell className='text-left font-normal text-ink-3'>
        <span aria-hidden>–</span>
        <span className='sr-only'>값 없음</span>
      </TableCell>
    );
  return (
    <TableCell
      className={cn(
        'text-left',
        result === 'won' && 'font-bold',
        result === 'below' && 'font-semibold text-danger',
        (result === 'above' || result === 'unknown') && 'font-normal text-ink-3'
      )}
    >
      {RESULT_WORD[result]}
    </TableCell>
  );
}

export function CountedNotices({ business }: { readonly business: BusinessLine }) {
  if (business.notices.length === 0)
    return <p className='px-3 py-4 text-table text-ink-3'>이 달에 비교한 공고가 없어요.</p>;
  return (
    <Table density='kit'>
      <caption className='sr-only'>{business.name} 비교한 공고</caption>
      {/* 학교 칸은 이름 폭만 쓰고 값·결과 칸 다섯이 남는 폭을 나눈다. 학교 칸이 남는 폭을 받으면 이름과 첫 값 사이가 빈다. */}
      <colgroup>
        <col />
        <col className='w-1/7' />
        <col className='w-1/7' />
        <col className='w-1/7' />
        <col className='w-1/7' />
        <col className='w-1/7' />
      </colgroup>
      <TableHeader>
        <TableRow>
          <TableHead scope='col'>학교</TableHead>
          <TableHead scope='col'>낙찰 값</TableHead>
          <TableHead scope='col'>내 값</TableHead>
          <TableHead scope='col' className='text-left'>
            내 값 결과
          </TableHead>
          <TableHead scope='col'>eatbid 값</TableHead>
          <TableHead scope='col' className='text-left'>
            eatbid 값 결과
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {business.notices.map((notice) => (
          <TableRow key={notice.auctionId}>
            <TableHead scope='row' className='whitespace-normal'>
              <span className='flex flex-wrap items-center gap-1.5'>
                {notice.organization}
                {notice.differs ? <Badge variant='kit'>eatbid 값과 다르게 넣음</Badge> : null}
              </span>
              <TableCellSub>{notice.dayText}</TableCellSub>
            </TableHead>
            <TableCell>
              {notice.winningRate === null ? '모름' : formatValuePercent(notice.winningRate)}
            </TableCell>
            <TableCell>
              {notice.mineRate === null ? '모름' : formatValuePercent(notice.mineRate)}
            </TableCell>
            <Result result={notice.mineResult} />
            {notice.oursRate === null ? (
              <TableCell className='font-normal text-ink-3'>
                <span aria-hidden>–</span>
                <span className='sr-only'>값 없음</span>
              </TableCell>
            ) : (
              <TableCell className='font-bold text-brand-strong'>
                {formatBidValuePercent(notice.oursRate)}
                {notice.oursInSample ? <TableCellSub> 학습에 쓴 달</TableCellSub> : null}
              </TableCell>
            )}
            <Result result={notice.oursResult} />
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
