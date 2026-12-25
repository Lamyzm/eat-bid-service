/** @module 책임: 펼친 달력 위 오른쪽에 그 달의 합계를 쓴다. */
import { formatCount } from '@/shared/lib/number-format';
import { FlowText } from '@/shared/ui/flow-number';

import { monthTotal, type MonthDays } from '../utils/month-results';

export function MonthSummary({ days }: { readonly days: MonthDays }) {
  const { opened, won } = monthTotal(days);
  return (
    <p className='min-w-0 text-right text-table leading-snug font-medium text-tile-sub tabular-nums sm:text-label'>
      <span className='whitespace-nowrap'>
        <FlowText roll='digits' arrive>{`개찰 ${formatCount(opened)} 중`}</FlowText>
      </span>{' '}
      <b className='text-control font-bold whitespace-nowrap text-tile-ink sm:text-subhead'>
        <FlowText roll='digits' arrive>{`낙찰 ${formatCount(won)}`}</FlowText>
      </b>
    </p>
  );
}
