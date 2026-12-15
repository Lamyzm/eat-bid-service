/**
 * @module 책임: 지역 업체 표(업체·넣은 공고·하한 위 비율·낙찰 비율)를 그린다. 비율 칸은 %와 `N건 중 M건`을 함께 적고 분모가 0이면 `–`다.
 */
import type { Ratio } from '@/entities/auction-ledger/utils/ledger-ratio';
import { formatCount } from '@/shared/lib/number-format';
import { cn } from '@/shared/lib/cn';

import type { FirmRow } from '../utils/present-firms';

const HEAD = 'h-10 px-3.5 text-left text-label font-semibold text-ink-2 whitespace-nowrap';
const CELL = 'h-12 px-3.5 text-body border-t border-line';
const NUM = `${CELL} text-right tabular-nums`;

function RatioCell({ ratio }: { readonly ratio: Ratio }) {
  if (ratio.percentText === null) return <td className={NUM}>–</td>;
  return (
    <td className={NUM}>
      <span className='font-bold'>{ratio.percentText}</span>
      <span className='ml-2 text-label text-ink-2'>
        {formatCount(ratio.total)} 중 {formatCount(ratio.part)}
      </span>
    </td>
  );
}

export function FirmTable({
  areaName,
  rangeText,
  rows
}: {
  readonly areaName: string;
  readonly rangeText: string;
  readonly rows: readonly FirmRow[];
}) {
  return (
    <section
      aria-labelledby='analysis-firms-title'
      data-slot='analysis-firms'
      className='grid gap-3 rounded-panel bg-card px-7 py-6'
    >
      <div className='flex flex-wrap items-baseline justify-between gap-2'>
        <h2 id='analysis-firms-title' className='text-title font-bold'>
          {areaName} 업체
        </h2>
        <span className='text-label text-ink-2'>{rangeText}</span>
      </div>
      {rows.length === 0 ? (
        <p className='text-body text-ink-2'>넣은 업체가 없어요.</p>
      ) : (
        <div className='overflow-x-auto'>
          {/* 숫자 칸 셋은 판 폭의 1/5씩 잡는다. 업체 칸이 남는 폭을 다 먹으면 넓은 창에서 이름과 숫자 사이가 비었다(#971). */}
          <table className='w-full min-w-xl table-fixed border-collapse'>
            <caption className='sr-only'>{areaName} 업체, 넣은 공고 많은 순</caption>
            <colgroup>
              <col />
              <col className='w-1/5' />
              <col className='w-1/5' />
              <col className='w-1/5' />
            </colgroup>
            <thead>
              <tr>
                <th scope='col' className={HEAD}>
                  업체
                </th>
                <th scope='col' className={`${HEAD} text-right`}>
                  넣은 공고
                </th>
                <th scope='col' className={`${HEAD} text-right`}>
                  하한 위 비율
                </th>
                <th scope='col' className={`${HEAD} text-right`}>
                  낙찰 비율
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key} className={cn(row.mine && 'bg-brand-weak')}>
                  <th scope='row' className={cn(CELL, 'text-left font-semibold')}>
                    {row.name}
                    {row.mine ? (
                      <span className='ml-2 text-label text-brand-strong'>내 사업장</span>
                    ) : null}
                  </th>
                  <td className={NUM}>{formatCount(row.submitted)}</td>
                  <RatioCell ratio={row.above} />
                  <RatioCell ratio={row.won} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
