/**
 * @module 책임: 사업장 여럿 계정의 `사업장마다 M월` 요약 표(사업장 한 줄씩 셈한 공고 · 실제 낙찰 `내 값` · 값만 바꿔 센 낙찰 `eatbid 값`,
 * 공고 기준 합계 줄)와 줄을 누르면 그 아래 펼치는 달별 표를 그린다(PDR-0018 보충 2026-12-18). 넓은 화면에서는 펼침 줄을 감추고 옆 판이
 * 같은 달별 표를 맡는다(`monthly-report.css`).
 */
import { Fragment } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { cn } from '@/shared/lib/cn';
import { Badge } from '@/shared/ui/badge';
import { Icons } from '@/shared/ui/icons';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow
} from '@/shared/ui/table';

import type { MonthlyReportView } from '../utils/present-monthly-report';
import { MonthLines } from './month-lines';
import { WinCell } from './win-cell';

export function BusinessLines({
  view,
  openId,
  onToggle
}: {
  readonly view: MonthlyReportView;
  readonly openId: string | null;
  readonly onToggle: (businessId: string) => void;
}) {
  const monthText = view.title.replace(' 리포트', '');
  return (
    <Table density='kit'>
      <caption className='sr-only'>사업장마다 {monthText} 낙찰</caption>
      {/* 사업장 칸은 이름 폭만 쓰고 숫자 칸 넷이 남는 폭을 고루 나눈다. 이름 칸이 남는 폭을 받으면 넓은 판에서 이름과 첫 숫자 사이가
          판의 4분의 1 넘게 빈다(layout-grammar 줄 안 빈칸). */}
      <colgroup>
        <col />
        <col className='w-1/4' />
        <col className='w-1/4' />
        <col className='w-1/4' />
        <col className='w-1/4' />
      </colgroup>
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
          <TableHead aria-hidden />
        </TableRow>
        <TableRow>
          <TableHead scope='col'>사업장</TableHead>
          <TableHead scope='col'>셈한 공고</TableHead>
          <TableHead scope='col'>내 값</TableHead>
          <TableHead scope='col'>eatbid 값</TableHead>
          <TableHead scope='col'>
            <span className='sr-only'>달마다 표</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {view.businesses.map((business) => {
          const open = business.businessId === openId;
          const panelId = `monthly-lines-${business.businessId}`;
          return (
            <Fragment key={business.businessId}>
              <TableRow
                data-slot='monthly-business-row'
                data-open={open}
                className={cn(open && '[&>*]:bg-press')}
              >
                <TableHead scope='row' className='align-top pt-1'>
                  <span className='inline-flex items-center gap-1.5'>
                    {business.name}
                    {business.outsidePass ? <Badge variant='kit'>값 안 받는 곳</Badge> : null}
                  </span>
                </TableHead>
                <TableCell className='align-top pt-1'>{formatCount(business.counted)}</TableCell>
                {business.outsidePass ? (
                  <>
                    <TableCell className='font-normal text-ink-3'>–</TableCell>
                    <TableCell className='font-normal text-ink-3'>–</TableCell>
                  </>
                ) : (
                  <>
                    <WinCell tally={business.mine} tone='mine' />
                    <WinCell tally={business.ours} tone='ours' />
                  </>
                )}
                {/* 한 줄 칸(이름·셈한 공고·단추)은 두 줄 칸(건수 위·금액 아래)의 건수 줄에 맞춘다. 가운데에 두면 이름·셈한 공고·단추만
                    한 줄이 되어 셈한 공고와 단추 사이가 넓은 판에서 한 줄 안 빈칸으로 읽힌다(layout-grammar). */}
                <TableCell className='align-top pt-0'>
                  <button
                    type='button'
                    aria-expanded={open}
                    aria-controls={open ? panelId : undefined}
                    onClick={() => onToggle(business.businessId)}
                    className='inline-flex h-6 items-center gap-0.5 rounded-chip px-2 text-table font-semibold text-ink-3 hover:text-ink-1 focus-visible:outline-2 focus-visible:outline-brand'
                  >
                    {open ? '접기' : '펼치기'}
                    {open ? (
                      <Icons.chevronUp aria-hidden className='size-4' />
                    ) : (
                      <Icons.chevronDown aria-hidden className='size-4' />
                    )}
                    <span className='sr-only'> {business.name} 월별 표</span>
                  </button>
                </TableCell>
              </TableRow>
              {open ? (
                <tr className='monthly-inline'>
                  <td colSpan={5} className='border-b border-line p-0'>
                    <section
                      id={panelId}
                      aria-label={`${business.name} 월별 낙찰`}
                      className='mx-3 mb-3 rounded-panel bg-surface px-1 pt-1 pb-2'
                    >
                      <h4 className='px-3 pt-2.5 text-label font-bold text-ink-1'>
                        {business.name} · 월별
                      </h4>
                      <MonthLines business={business} />
                    </section>
                  </td>
                </tr>
              ) : null}
            </Fragment>
          );
        })}
      </TableBody>
      {view.total === null ? null : (
        <TableFooter>
          <TableRow>
            <TableHead scope='row' className='font-bold'>
              <span className='inline-flex items-center gap-1.5'>
                합계 <Badge variant='kit'>공고 기준</Badge>
              </span>
            </TableHead>
            <TableCell className='font-bold'>{formatCount(view.total.counted)}</TableCell>
            <WinCell tally={view.total.mine} tone='mine' strong />
            <WinCell tally={view.total.ours} tone='ours' strong />
            <TableCell aria-hidden />
          </TableRow>
        </TableFooter>
      )}
    </Table>
  );
}
