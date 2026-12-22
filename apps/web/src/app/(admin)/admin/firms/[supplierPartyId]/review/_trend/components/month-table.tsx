/**
 * @module 책임: 달별 낙찰 그림과 같은 숫자를 접힌 표(달·내 값·eatbid 값·하한 위 비율)로 그린다. 달 이름을 결과 화면의 그 달로 잇지 않는다 —
 * 결과 화면은 내 사업장만 보이므로 운영자가 남의 업체를 볼 때 이으면 그 업체가 아니라 운영자 자신의 결과로 간다(#403). 그림을 못 보는
 * 사람과 금액까지 보려는 사람이 같은 숫자를 읽는 자리다. 이용권 밖 달도 미리 계산해 둔 값을 eatbid 값으로 센 숫자다(#1150 — 로더가 옮긴다).
 */
import type { ReactNode } from 'react';

import { formatCount } from '@/shared/lib/number-format';

import type { WinTally } from '@/entities/auction-ledger/utils/report-numbers';
import {
  gapText,
  type TrendMonth,
  type TrendView
} from '@/entities/auction-ledger/utils/present-trend';

function Tally({ tally }: { readonly tally: WinTally }) {
  return (
    <>
      <b className='font-bold text-ink-1'>{formatCount(tally.count)}</b>
      {tally.count === 0 ? null : (
        <span className='ml-2 text-ink-2'>{tally.amountText ?? '모름'}</span>
      )}
    </>
  );
}

function MonthRow({ cell, note }: { readonly cell: TrendMonth; readonly note: ReactNode }) {
  return (
    <tr className='h-11'>
      <th scope='row' className='pl-4 text-start font-semibold'>
        {cell.yearText === null ? null : <span className='mr-1'>{cell.yearText}</span>}
        {cell.monthText}
      </th>
      {cell.gap === null ? (
        <>
          <td className='text-end'>
            <Tally tally={cell.mine} />
          </td>
          <td className='text-end'>
            <Tally tally={cell.ours} />
            {note === null ? null : <span className='ml-2'>{note}</span>}
          </td>
        </>
      ) : (
        <td colSpan={2} className='text-end text-ink-2'>
          {gapText(cell.gap)}
        </td>
      )}
      <td className='pr-4 text-end'>
        {cell.floorAbove.percentText === null ? (
          <span className='text-ink-2'>–</span>
        ) : (
          <>
            <b className='font-bold'>{cell.floorAbove.percentText}</b>
            <span className='ml-2 text-ink-2'>
              {formatCount(cell.floorAbove.total)} 중 {formatCount(cell.floorAbove.part)}
            </span>
          </>
        )}
      </td>
    </tr>
  );
}

export function MonthTable({
  trend,
  name,
  renderMonthNote
}: {
  readonly trend: TrendView;
  readonly name: string;
  /** 달 줄의 eatbid 값 칸 앞에 붙는 라벨이다. 운영자 판이 그 달의 값 종류를 붙인다(#403). */
  readonly renderMonthNote?: (month: string) => ReactNode;
}) {
  return (
    <details data-slot='month-table' className='group border-t border-line pt-3'>
      <summary className='w-fit cursor-pointer rounded-chip px-2 py-1 text-label font-semibold text-ink-2 hover:bg-press'>
        달별 표
      </summary>
      <table className='mt-3 w-full border-collapse text-label tabular-nums'>
        <caption className='sr-only'>
          {name} {trend.rangeText} 달별 낙찰
        </caption>
        <thead>
          <tr className='h-10 border-b border-line text-ink-2'>
            <th scope='col' className='pl-4 text-start font-semibold'>
              달
            </th>
            <th scope='col' className='text-end font-semibold'>
              내 값
            </th>
            <th scope='col' className='text-end font-semibold'>
              eatbid 값
            </th>
            <th scope='col' className='pr-4 text-end font-semibold'>
              하한 위 비율
            </th>
          </tr>
        </thead>
        <tbody className='divide-y divide-line'>
          {trend.cells.toReversed().map((cell) => (
            <MonthRow key={cell.month} cell={cell} note={renderMonthNote?.(cell.month) ?? null} />
          ))}
        </tbody>
      </table>
    </details>
  );
}
