/**
 * @module 책임: 성적 화면에서 "전체"를 골랐을 때 사업장마다 지난 석 달을 한 줄로 요약한 표(넣은 공고, 내 값·eatbid 값 각각의 낙찰
 * 건수와 금액, 결론 표지)를 그린다. 줄을 누르면 그 사업장 성적으로 들어간다. 같은 집 사업장을 더한 합계 줄은 두지 않는다(#311).
 */
import Link from 'next/link';

import { VerdictMark } from '@/entities/auction-ledger/components/verdict-mark';
import { formatCount } from '@/shared/lib/number-format';
import { cn } from '@/shared/lib/cn';

import { TermHelp } from '@/app/(workspace)/review/_components/term-help';
import type { SummaryRow } from '@/app/(workspace)/review/load-review-page';
import { NO_VALUE_WORD } from '@/app/(workspace)/review/_utils/report-period';

const HEAD = 'h-10 text-label font-semibold text-ink-2';

function Count({ count, tone }: { readonly count: number; readonly tone: 'ours' | 'mine' }) {
  return (
    <td
      className={cn(
        // 훑어 고르는 표라 숫자는 이름보다 크지 않게 둔다. 판의 큰 숫자는 사업장 판 하나에만 있다.
        'text-end text-body font-bold tabular-nums',
        count === 0 ? 'text-ink-2' : tone === 'ours' ? 'text-brand-strong' : 'text-ink-1'
      )}
    >
      {formatCount(count)}
    </td>
  );
}

function Row({ row }: { readonly row: SummaryRow }) {
  const { report } = row;
  const noValue = report.noValue === null ? null : NO_VALUE_WORD[report.noValue];
  return (
    <tr
      data-slot='review-summary-row'
      className='relative h-16 border-t border-line hover:bg-press focus-within:bg-press'
    >
      <th scope='row' className='pl-4 text-start'>
        {/* 줄 전체가 눌리도록 링크의 덮개를 줄에 펼친다. 이름이 링크의 접근 가능한 이름이다. */}
        <Link
          href={row.href}
          className='block truncate text-body font-bold text-ink-1 after:absolute after:inset-0 after:content-[""] focus-visible:outline-none'
        >
          {report.name}
        </Link>
      </th>
      <td className='text-end text-body font-semibold tabular-nums'>
        {formatCount(report.placed)}
      </td>
      <Count count={report.mine.count} tone='mine' />
      <td className='pr-3 text-end text-body font-bold tabular-nums'>
        {report.mine.amountText ?? '모름'}
      </td>
      {noValue === null ? (
        <>
          <Count count={report.ours.count} tone='ours' />
          <td className='pr-3 text-end text-body font-bold tabular-nums'>
            {report.ours.amountText ?? '모름'}
          </td>
        </>
      ) : (
        <td colSpan={2} className='pr-3 text-end text-body font-semibold text-ink-2'>
          {noValue}
        </td>
      )}
      <td className='ps-6 text-start'>
        <VerdictMark verdict={report.verdict} />
      </td>
    </tr>
  );
}

export function BusinessSummary({
  rows,
  rangeText
}: {
  readonly rows: readonly SummaryRow[];
  readonly rangeText: string;
}) {
  return (
    <section
      aria-labelledby='review-summary-title'
      data-slot='review-summary'
      className='grid gap-4 rounded-panel bg-card px-7 py-6'
    >
      <div className='flex flex-wrap items-baseline gap-x-3 gap-y-1'>
        <h2 id='review-summary-title' className='text-title font-bold'>
          사업장별 성적
        </h2>
        <p className='text-label text-ink-2 tabular-nums'>{rangeText}</p>
      </div>
      <div className='overflow-x-auto'>
        <table className='w-full table-fixed border-collapse'>
          <caption className='sr-only'>사업장별 {rangeText} 낙찰</caption>
          {/* 모든 칸에 폭을 주어 table-fixed가 남는 폭을 칸마다 비율대로 나눈다. 사업장 칸만 남는 폭을 받으면 넓은 창에서 이름과
            숫자 사이가 비었다(#971). */}
          {/* 넓은 판에서 남는 폭은 칸 폭 비율로 나뉜다. 결론은 칸 왼쪽에 붙여 eatbid 값 묶음 바로 옆에 서게 하고, 남는 폭은 줄 끝에
              둔다 — 오른쪽 끝에 붙이면 넓은 창에서 묶음과 결론 사이가 판의 5분의 1쯤 빈다(#1073). */}
          <colgroup>
            <col className='w-60' />
            <col className='w-28' />
            <col className='w-24' />
            <col className='w-32' />
            {/* eatbid 값 두 칸은 사업장 판의 eatbid 값 줄과 같은 옅은 바탕으로 묶는다. */}
            <col className='w-24 bg-brand-weak/50' />
            <col className='w-32 bg-brand-weak/50' />
            <col className='w-40' />
          </colgroup>
          <thead>
            <tr className={HEAD}>
              <td aria-hidden />
              <td aria-hidden />
              <th scope='colgroup' colSpan={2} className='px-3 align-bottom font-bold text-ink-1'>
                <span className='block border-b border-line pb-1.5'>내 값</span>
              </th>
              <th
                scope='colgroup'
                colSpan={2}
                aria-label='eatbid 값'
                className='px-3 align-bottom font-bold text-brand-strong'
              >
                <span className='flex items-center justify-center gap-x-0.5 border-b border-brand/40 pb-1.5'>
                  eatbid 값
                  <TermHelp term='eatbid 값' tableHead>
                    그달이 시작되기 전에 계산해 둔 값이에요. 결과를 보고 고치지 않아요.
                  </TermHelp>
                </span>
              </th>
              <td aria-hidden />
            </tr>
            <tr className={HEAD}>
              <th scope='col' className='pl-4 text-start font-semibold'>
                사업장
              </th>
              <th scope='col' className='text-end font-semibold'>
                넣은 공고
              </th>
              <th scope='col' aria-label='낙찰' className='text-end font-semibold'>
                <span className='inline-flex items-center gap-x-0.5'>
                  <TermHelp term='낙찰' tableHead>
                    eatbid 값이 있는 공고 가운데 낙찰로 끝난 공고 수예요.
                  </TermHelp>
                  낙찰
                </span>
              </th>
              <th scope='col' className='pr-3 text-end font-semibold'>
                낙찰 금액
              </th>
              <th scope='col' className='text-end font-semibold'>
                낙찰
              </th>
              <th scope='col' className='pr-3 text-end font-semibold'>
                낙찰 금액
              </th>
              <th scope='col' className='ps-6 text-start font-semibold'>
                결론
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <Row key={row.report.businessId} row={row} />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
