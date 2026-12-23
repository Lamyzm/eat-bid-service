/** @module 책임: 펼친 달력 위 오른쪽에 그 달의 합계와, 달력의 파란 점이 무엇인지를 그 수와 함께 쓴다. 두 줄이 달 옮기는 단추 높이 안에 든다. */
import { formatCount } from '@/shared/lib/number-format';

import { monthTotal, type MonthDays } from '../utils/month-results';
import { newCountText, newResultsOfMonth, type NewResults } from '../utils/new-results';
import { NewDot } from './new-badge';

export function MonthSummary({
  month,
  days,
  fresh
}: {
  readonly month: string;
  readonly days: MonthDays;
  readonly fresh: NewResults | null;
}) {
  const { opened, won } = monthTotal(days);
  const news = newResultsOfMonth(fresh, month);
  return (
    <div className='grid min-w-0 justify-items-end text-right text-table leading-snug font-medium text-tile-sub tabular-nums'>
      <p>
        <span className='whitespace-nowrap'>개찰 {formatCount(opened)} 중</span>{' '}
        <b className='font-bold whitespace-nowrap text-tile-ink'>낙찰 {formatCount(won)}</b>
      </p>
      {news === null ? null : (
        <p className='inline-flex items-center gap-1.5 whitespace-nowrap'>
          <NewDot />
          {newCountText(news)}
        </p>
      )}
    </div>
  );
}
