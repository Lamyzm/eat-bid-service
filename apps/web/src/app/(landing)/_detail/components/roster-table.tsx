/**
 * @module 책임: 공고 상세 그림의 '명단' — 하한미달 줄, 하한선 구분 줄, 개찰 순위 줄과 접힌 나머지를 사이트 공고 상세와 같은 열 순서로
 * 그린다. 내 사업장 줄은 표지로 따로 보인다. 좁은 폭에서는 결과 열이 밀려나지 않게 순위·금액·차이 열을 접고 업체 칸만 줄을 바꾼다.
 */
import { cn } from '@/shared/lib/cn';

import {
  CLOSED_AUCTION,
  ROSTER_ABOVE,
  ROSTER_BELOW,
  ROSTER_FOLDED,
  type RosterRow
} from '@/app/(landing)/_utils/landing-example';

const CELL = 'px-2.5 py-2 whitespace-nowrap';
const NUM = cn(CELL, 'text-end tabular-nums');

function Row({ row }: { readonly row: RosterRow }) {
  const below = row.result === '하한미달';
  return (
    <tr className={cn('border-t border-line', row.mine && 'bg-brand-weak')}>
      <td className={cn(CELL, 'hidden tabular-nums sm:table-cell')}>{row.rank}</td>
      <td className={cn('px-2.5 py-2 sm:whitespace-nowrap', row.mine && 'font-bold')}>
        {row.firm}
        {row.mine ? (
          <span className='ms-1.5 inline-block rounded-chip bg-brand px-1.5 py-0.5 font-bold text-on-brand'>
            내 사업장
          </span>
        ) : null}
      </td>
      <td className={NUM}>{row.percent}</td>
      <td className={cn(NUM, 'hidden sm:table-cell')}>{row.won}</td>
      <td className={cn(CELL, below && 'font-semibold text-danger')}>{row.result}</td>
      <td className={cn(NUM, 'hidden sm:table-cell')}>{row.gap}</td>
    </tr>
  );
}

export function RosterTable() {
  return (
    <div>
      <table className='w-full border-collapse'>
        <thead>
          <tr className='text-ink-2'>
            <th className={cn(CELL, 'hidden text-start font-semibold sm:table-cell')}>개찰 순위</th>
            <th className={cn(CELL, 'text-start font-semibold')}>업체</th>
            <th className={cn(NUM, 'font-semibold')}>기초금액 대비</th>
            <th className={cn(NUM, 'hidden font-semibold sm:table-cell')}>금액</th>
            <th className={cn(CELL, 'text-start font-semibold')}>결과</th>
            <th className={cn(NUM, 'hidden font-semibold sm:table-cell')}>낙찰과 차이</th>
          </tr>
        </thead>
        <tbody>
          {ROSTER_BELOW.map((row) => (
            <Row key={row.firm} row={row} />
          ))}
          <tr className='border-t-2 border-danger'>
            <td colSpan={6} className={cn(CELL, 'font-semibold text-danger')}>
              하한선 {CLOSED_AUCTION.floorLine}
            </td>
          </tr>
          {ROSTER_ABOVE.map((row) => (
            <Row key={row.firm} row={row} />
          ))}
          <tr className='border-t border-line'>
            <td colSpan={6} className={cn(CELL, 'text-center text-ink-3')}>
              {ROSTER_FOLDED}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
